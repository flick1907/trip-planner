import {
  MAX_GROUP_SIZE,
  can,
  type Action,
  type CreateInvitationInput,
  type Invitation,
  type InvitationPreview,
  type Member,
} from '@rendezvous/shared';
import type { TripInvitation, TripMember } from '../../generated/prisma/client.js';
import type { Actor, TripActor } from '../../lib/actor.js';
import { config } from '../../lib/config.js';
import { db, serializable, type Tx } from '../../lib/db.js';
import { toMembershipDto, toTripDto } from '../../lib/dto.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { newOpaqueToken, sha256 } from '../../lib/tokens.js';
import { auditService } from '../audit/audit.service.js';
import { membershipRepository as repo } from './membership.repository.js';

const FORMER_MEMBER = 'Former member';

function authorize(ctx: TripActor, action: Action) {
  if (!can(ctx.member.role, action))
    throw new AppError('FORBIDDEN', 'You do not have permission to do that');
}

async function requireTargetMember(ctx: TripActor, memberId: string, tx?: Tx) {
  const m = await repo.findInTrip(ctx.member.tripId, memberId, tx);
  if (!m || m.status !== 'active') throw new AppError('NOT_FOUND', 'Member not found');
  return m;
}

/** Status as seen now: expiry is evaluated lazily (no background job before Phase 7). */
const effectiveStatus = (i: TripInvitation): Invitation['status'] =>
  i.status === 'pending' && i.expiresAt <= new Date() ? 'expired' : i.status;

const toInvitationDto = (i: TripInvitation): Invitation => ({
  id: i.id,
  roleOnJoin: i.roleOnJoin,
  email: i.email,
  expiresAt: i.expiresAt.toISOString(),
  maxUses: i.maxUses,
  useCount: i.useCount,
  status: effectiveStatus(i),
  createdAt: i.createdAt.toISOString(),
});

const invalid = (message: string) => new AppError('INVITATION_INVALID', message);
function assertUsable<T extends TripInvitation & { trip: { status: string } }>(i: T | null): T {
  if (!i) throw invalid('This invitation link is not valid');
  const status = effectiveStatus(i);
  if (status === 'expired') throw invalid('This invitation has expired');
  if (status === 'revoked') throw invalid('This invitation was revoked');
  if (status !== 'pending' || i.trip.status === 'archived')
    throw invalid('This invitation is no longer valid');
  return i;
}

export function assertTripWritable(ctx: TripActor) {
  if (ctx.member.trip.status === 'archived')
    throw new AppError('CONFLICT', 'This trip is archived');
}

async function setStatus(ctx: TripActor, target: TripMember, status: 'left' | 'removed') {
  return db.$transaction(async (tx) => {
    const after = await repo.update(
      ctx.member.tripId,
      target.id,
      { status, leftAt: new Date() },
      tx,
    );
    await auditService.record(tx, ctx, {
      tripId: ctx.member.tripId,
      action: status === 'left' ? 'member.leave' : 'member.remove',
      entityType: 'TripMember',
      entityId: target.id,
      before: toMembershipDto(target),
      after: toMembershipDto(after),
    });
  });
}

export const membershipService = {
  findActiveMember: (tripId: string, userId: string) => repo.findActive(tripId, userId),
  countActive: (tripId: string, tx?: Tx) => repo.countActive(tripId, tx),
  createOwner: (tx: Tx, tripId: string, userId: string) =>
    repo.create({ id: uuidv7(), tripId, userId, role: 'owner' }, tx),

  async list(ctx: TripActor): Promise<Member[]> {
    const rows = await repo.listWithUsers(ctx.member.tripId);
    return rows.map((r) => ({
      ...toMembershipDto(r),
      displayName: r.user.deletedAt ? FORMER_MEMBER : r.user.displayName,
      avatarUrl: r.user.deletedAt ? null : r.user.avatarUrl,
    }));
  },

  async changeRole(ctx: TripActor, memberId: string, role: 'admin' | 'member') {
    authorize(ctx, 'member.changeRole');
    const target = await requireTargetMember(ctx, memberId);
    if (target.role === 'owner')
      throw new AppError('CONFLICT', 'Use ownership transfer to change the owner');
    if (target.role === role) return toMembershipDto(target);
    return db.$transaction(async (tx) => {
      const after = await repo.update(ctx.member.tripId, target.id, { role }, tx);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'member.role_change',
        entityType: 'TripMember',
        entityId: target.id,
        before: toMembershipDto(target),
        after: toMembershipDto(after),
      });
      return toMembershipDto(after);
    });
  },

  /** DELETE /members/:id — leave when it's yourself, otherwise remove. */
  async removeOrLeave(ctx: TripActor, memberId: string) {
    const target = await requireTargetMember(ctx, memberId);
    if (target.id === ctx.member.id) {
      if (target.role === 'owner')
        throw new AppError('CONFLICT', 'Transfer ownership before leaving the trip');
      // [OPEN Q5/F7] leaving with an unsettled balance — revisit when expenses land (Phase 5).
      return setStatus(ctx, target, 'left');
    }
    if (target.role === 'owner') throw new AppError('FORBIDDEN', 'The owner cannot be removed');
    authorize(ctx, target.role === 'admin' ? 'member.removeAdmin' : 'member.removeMember');
    return setStatus(ctx, target, 'removed');
  },

  async transferOwnership(ctx: TripActor, memberId: string) {
    authorize(ctx, 'trip.transferOwnership');
    return db.$transaction(async (tx) => {
      const target = await requireTargetMember(ctx, memberId, tx);
      if (target.id === ctx.member.id) throw new AppError('CONFLICT', 'You already own this trip');
      // Demote first: the partial unique index allows only one active owner at a time.
      const oldOwner = await repo.update(ctx.member.tripId, ctx.member.id, { role: 'admin' }, tx);
      const newOwner = await repo.update(ctx.member.tripId, target.id, { role: 'owner' }, tx);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'trip.transfer_ownership',
        entityType: 'TripMember',
        entityId: target.id,
        before: { ownerMemberId: ctx.member.id },
        after: { ownerMemberId: newOwner.id },
      });
      return { previousOwner: toMembershipDto(oldOwner), newOwner: toMembershipDto(newOwner) };
    });
  },

  // ── Invitations ──
  async listInvitations(ctx: TripActor) {
    authorize(ctx, 'invitation.manage');
    return (await repo.listInvitations(ctx.member.tripId)).map(toInvitationDto);
  },

  async createInvitation(ctx: TripActor, input: CreateInvitationInput) {
    authorize(ctx, 'invitation.manage');
    if (input.roleOnJoin === 'admin') authorize(ctx, 'invitation.grantAdmin');
    assertTripWritable(ctx);
    const token = newOpaqueToken();
    const inv = await db.$transaction(async (tx) => {
      const row = await tx.tripInvitation.create({
        data: {
          id: uuidv7(),
          tripId: ctx.member.tripId,
          tokenHash: sha256(token),
          createdByMemberId: ctx.member.id,
          email: input.email ?? null,
          roleOnJoin: input.roleOnJoin,
          maxUses: input.maxUses ?? null,
          expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000),
        },
      });
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'invitation.create',
        entityType: 'TripInvitation',
        entityId: row.id,
        after: toInvitationDto(row),
      });
      return row;
    });
    // shortcut: first CORS origin is the web app origin; add a dedicated env var if they ever differ.
    const url = `${config.CORS_ORIGINS[0]}/join/${token}`;
    return { invitation: toInvitationDto(inv), url };
  },

  async revokeInvitation(ctx: TripActor, id: string) {
    authorize(ctx, 'invitation.manage');
    const inv = await repo.findInvitationInTrip(ctx.member.tripId, id);
    if (!inv) throw new AppError('NOT_FOUND', 'Invitation not found');
    if (inv.status !== 'pending') return; // idempotent
    await db.$transaction(async (tx) => {
      const after = await repo.updateInvitation(
        inv.id,
        { status: 'revoked', revokedAt: new Date() },
        tx,
      );
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'invitation.revoke',
        entityType: 'TripInvitation',
        entityId: inv.id,
        before: toInvitationDto(inv),
        after: toInvitationDto(after),
      });
    });
  },

  async preview(token: string): Promise<InvitationPreview> {
    const inv = assertUsable(await repo.findInvitationByHash(sha256(token)));
    const owner = await repo.findOwnerName(inv.tripId);
    const organiserName = !owner || owner.user.deletedAt ? FORMER_MEMBER : owner.user.displayName;
    return { tripName: inv.trip.name, organiserName, status: 'pending' };
  },

  /** Idempotent for existing active members; consumes a use only on a successful join. */
  async accept(actor: Actor, token: string) {
    return serializable(async (tx) => {
      const inv = assertUsable(await repo.lockInvitationByHash(tx, sha256(token)));
      const tripId = inv.tripId;
      const existing = await repo.findByUser(tripId, actor.userId, tx);
      if (existing?.status === 'active')
        return {
          trip: toTripDto(inv.trip),
          membership: toMembershipDto(existing),
          counts: { members: await repo.countActive(tripId, tx) },
        };
      if (existing?.status === 'removed') throw invalid('You were removed from this trip');
      const count = await repo.countActive(tripId, tx);
      if (count >= MAX_GROUP_SIZE) throw new AppError('CONFLICT', 'This trip is full');

      const member = existing
        ? await repo.update(
            tripId,
            existing.id,
            { status: 'active', role: inv.roleOnJoin, leftAt: null, joinedAt: new Date() },
            tx,
          )
        : await repo.create(
            { id: uuidv7(), tripId, userId: actor.userId, role: inv.roleOnJoin },
            tx,
          );
      const useCount = inv.useCount + 1;
      await repo.updateInvitation(
        inv.id,
        {
          useCount,
          ...(inv.maxUses !== null && useCount >= inv.maxUses
            ? { status: 'accepted' as const }
            : {}),
        },
        tx,
      );
      await auditService.record(tx, actor, {
        tripId,
        action: 'member.join',
        entityType: 'TripMember',
        entityId: member.id,
        after: { ...toMembershipDto(member), invitationId: inv.id },
      });
      return {
        trip: toTripDto(inv.trip),
        membership: toMembershipDto(member),
        counts: { members: count + 1 },
      };
    });
  },
};
