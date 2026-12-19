import {
  can,
  checkDeadline,
  type CreatePollInput,
  type DecisionInput,
  type Poll,
  type PollStatus,
} from '@rendezvous/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { TripActor } from '../../lib/actor.js';
import { clock } from '../../lib/clock.js';
import { serializable, type Tx } from '../../lib/db.js';
import { isoDate } from '../../lib/dto.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { auditService } from '../audit/audit.service.js';
import { assertTripWritable } from '../membership/membership.service.js';
import { pollInclude, pollsRepository as repo } from './polls.repository.js';

type Row = Prisma.PollGetPayload<{ include: typeof pollInclude }>;

const notFound = () => new AppError('NOT_FOUND', 'Poll not found');
const forbid = () => new AppError('FORBIDDEN', 'You do not have permission to do that');
const invalid = (path: string, message: string) =>
  new AppError('VALIDATION_ERROR', message, [{ path, message }]);

/** Lazy deadline closure (DEVELOPMENT_ROADMAP P4): an open poll past its deadline *is* closed. */
const effective = (p: Row, now: Date): { status: PollStatus; closedAt: Date | null } =>
  p.status === 'open' && p.deadline && p.deadline <= now
    ? { status: 'closed', closedAt: p.deadline }
    : { status: p.status, closedAt: p.closedAt };

export function toPollDto(
  p: Row,
  viewerUserId: string,
  memberIds: Map<string, string>,
  now: Date,
): Poll {
  const eff = effective(p, now);
  // Hidden results are masked in the API, not only the UI (PRODUCT_SPEC §D).
  const visible = p.resultsVisibility === 'live' || eff.status !== 'open';
  const counts = new Map<string, string[]>();
  for (const v of p.votes) counts.set(v.optionId, [...(counts.get(v.optionId) ?? []), v.userId]);
  const max = Math.max(0, ...[...counts.values()].map((a) => a.length));
  return {
    id: p.id,
    type: p.type,
    title: p.title,
    description: p.description,
    deadline: p.deadline?.toISOString() ?? null,
    resultsVisibility: p.resultsVisibility,
    anonymous: p.anonymous,
    status: eff.status,
    closedAt: eff.closedAt?.toISOString() ?? null,
    createdByMemberId: p.createdByMemberId,
    createdAt: p.createdAt.toISOString(),
    options: p.options.map((o) => {
      const voters = counts.get(o.id) ?? [];
      return {
        id: o.id,
        label: o.label,
        destinationId: o.destinationId,
        position: o.position,
        votes: visible ? voters.length : null,
        voterMemberIds:
          visible && !p.anonymous ? voters.map((u) => memberIds.get(u) ?? 'former') : null,
      };
    }),
    totalVotes: visible ? p.votes.length : null,
    myVoteOptionId: p.votes.find((v) => v.userId === viewerUserId)?.optionId ?? null,
    leaders:
      visible && max > 0
        ? p.options.filter((o) => (counts.get(o.id)?.length ?? 0) === max).map((o) => o.id)
        : [],
    decision: p.decision && {
      chosenOptionId: p.decision.chosenOptionId,
      decidedByMemberId: p.decision.decidedByMemberId,
      decidedAt: p.decision.decidedAt.toISOString(),
      rationale: p.decision.rationale,
      provenance: 'confirmed',
    },
  };
}

async function dto(ctx: TripActor, row: Row) {
  return toPollDto(row, ctx.userId, await repo.memberIds(ctx.member.tripId), clock.now());
}
async function load(ctx: TripActor, id: string, tx?: Tx) {
  const p = await repo.find(ctx.member.tripId, id, tx);
  if (!p) throw notFound();
  return p;
}
const canManage = (ctx: TripActor, p: Row) =>
  can(ctx.member.role, 'poll.manage') || p.createdByMemberId === ctx.member.id;

/** Persist a lazily-expired poll so later reads/writes agree. */
async function settle(tx: Tx, p: Row, now: Date) {
  const eff = effective(p, now);
  if (eff.status === 'closed' && p.status === 'open')
    await tx.poll.update({
      where: { id: p.id },
      data: { status: 'closed', closedAt: eff.closedAt },
    });
  return eff.status;
}

export const pollsService = {
  async create(ctx: TripActor, input: CreatePollInput) {
    assertTripWritable(ctx);
    if (input.deadline) {
      const err = checkDeadline(input.deadline, clock.now(), isoDate(ctx.member.trip.endDate));
      if (err) throw invalid('deadline', err);
    }
    return serializable(async (tx) => {
      const ids = input.options.flatMap((o) => (o.destinationId ? [o.destinationId] : []));
      const found = await repo.liveDestinations(ctx.member.tripId, ids, tx);
      for (const [i, o] of input.options.entries()) {
        if (!o.destinationId) continue;
        const d = found.find((f) => f.id === o.destinationId);
        if (!d) throw invalid(`options.${i}.destinationId`, 'Destination not found in this trip');
        if (d.status === 'rejected')
          throw invalid(
            `options.${i}.destinationId`,
            'Rejected destinations cannot be poll options',
          );
      }
      const id = uuidv7();
      await tx.poll.create({
        data: {
          id,
          tripId: ctx.member.tripId,
          type: input.type,
          title: input.title,
          description: input.description ?? null,
          deadline: input.deadline ? new Date(input.deadline) : null,
          resultsVisibility: input.resultsVisibility,
          anonymous: input.anonymous,
          createdByMemberId: ctx.member.id,
          options: {
            create: input.options.map((o, position) => ({
              id: uuidv7(),
              label: o.label,
              destinationId: o.destinationId ?? null,
              position,
            })),
          },
        },
      });
      const row = await load(ctx, id, tx);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'poll.create',
        entityType: 'Poll',
        entityId: id,
        after: { title: input.title, options: input.options.length },
      });
      return row;
    }).then((row) => dto(ctx, row));
  },

  async list(ctx: TripActor, status?: PollStatus) {
    const [rows, ids] = await Promise.all([
      repo.list(ctx.member.tripId),
      repo.memberIds(ctx.member.tripId),
    ]);
    const now = clock.now();
    return rows
      .map((r) => toPollDto(r, ctx.userId, ids, now))
      .filter((p) => !status || p.status === status);
  },

  get: async (ctx: TripActor, id: string) => dto(ctx, await load(ctx, id)),

  async vote(ctx: TripActor, id: string, optionId: string) {
    assertTripWritable(ctx);
    const row = await serializable(async (tx) => {
      const p = await load(ctx, id, tx);
      if ((await settle(tx, p, clock.now())) !== 'open')
        throw new AppError('POLL_CLOSED', 'This poll is closed');
      if (!p.options.some((o) => o.id === optionId))
        throw invalid('optionId', 'Option is not part of this poll');
      // One vote per member (UNIQUE(poll_id,user_id)); changing it is an update. Not audited: votes may be anonymous.
      const now = clock.now();
      await tx.vote.upsert({
        where: { pollId_userId: { pollId: id, userId: ctx.userId } },
        create: { id: uuidv7(), pollId: id, optionId, userId: ctx.userId, castAt: now },
        update: { optionId, changedAt: now },
      });
      return load(ctx, id, tx);
    });
    return dto(ctx, row);
  },

  async close(ctx: TripActor, id: string) {
    assertTripWritable(ctx);
    const row = await serializable(async (tx) => {
      const p = await load(ctx, id, tx);
      if (!canManage(ctx, p)) throw forbid();
      const status = await settle(tx, p, clock.now());
      if (status === 'cancelled') throw new AppError('CONFLICT', 'This poll was cancelled');
      if (status === 'open') {
        await tx.poll.update({ where: { id }, data: { status: 'closed', closedAt: clock.now() } });
        await auditService.record(tx, ctx, {
          tripId: ctx.member.tripId,
          action: 'poll.close',
          entityType: 'Poll',
          entityId: id,
        });
      }
      return load(ctx, id, tx);
    });
    return dto(ctx, row);
  },

  async decide(ctx: TripActor, id: string, input: DecisionInput) {
    assertTripWritable(ctx);
    if (!can(ctx.member.role, 'poll.manage'))
      throw new AppError('FORBIDDEN', 'Only an organiser can record a decision');
    const row = await serializable(async (tx) => {
      const p = await load(ctx, id, tx);
      const status = await settle(tx, p, clock.now());
      if (status !== 'closed')
        throw new AppError(
          'CONFLICT',
          status === 'open' ? 'Close the poll before deciding' : 'This poll was cancelled',
        );
      if (p.decision) throw new AppError('CONFLICT', 'A decision was already recorded');
      const option = p.options.find((o) => o.id === input.chosenOptionId);
      if (!option) throw invalid('chosenOptionId', 'Option is not part of this poll');
      const now = clock.now();
      await tx.decision.create({
        data: {
          id: uuidv7(),
          pollId: id,
          tripId: ctx.member.tripId,
          chosenOptionId: option.id,
          decidedByMemberId: ctx.member.id,
          decidedAt: now,
          rationale: input.rationale ?? null,
        },
      });
      // A decision confirms the linked destination (PRODUCT_SPEC §B/§D).
      if (option.destinationId)
        await tx.destination.updateMany({
          where: { id: option.destinationId, tripId: ctx.member.tripId, deletedAt: null },
          data: {
            status: 'confirmed',
            confirmedByMemberId: ctx.member.id,
            confirmedAt: now,
            version: { increment: 1 },
          },
        });
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'poll.decide',
        entityType: 'Poll',
        entityId: id,
        after: { chosenOptionId: option.id, destinationId: option.destinationId },
      });
      return load(ctx, id, tx);
    });
    return dto(ctx, row);
  },

  async cancel(ctx: TripActor, id: string) {
    assertTripWritable(ctx);
    await serializable(async (tx) => {
      const p = await load(ctx, id, tx);
      if (!canManage(ctx, p)) throw forbid();
      if (p.decision) throw new AppError('CONFLICT', 'A decided poll cannot be cancelled');
      if (p.status === 'cancelled') return;
      await tx.poll.update({
        where: { id },
        data: { status: 'cancelled', closedAt: p.closedAt ?? clock.now() },
      });
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'poll.cancel',
        entityType: 'Poll',
        entityId: id,
      });
    });
  },
};
