import {
  can,
  checkTripDates,
  type CreateTripInput,
  type TripWithMembership,
  type UpdateTripInput,
} from '@rendezvous/shared';
import type { TripStatus } from '../../generated/prisma/client.js';
import type { Actor, TripActor } from '../../lib/actor.js';
import { db } from '../../lib/db.js';
import { fromIsoDate, isoDate, toMembershipDto, toTripDto } from '../../lib/dto.js';
import { today } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { auditService } from '../audit/audit.service.js';
import { assertTripWritable, membershipService } from '../membership/membership.service.js';
import { tripsRepository as repo } from './trips.repository.js';

/** D-027: one place that turns rule issues into a 400. */
function assertDates(
  v: { startDate: string; endDate: string },
  changed?: { startDate?: boolean; endDate?: boolean },
) {
  const issues = checkTripDates(v, today(), changed);
  if (issues.length) throw new AppError('VALIDATION_ERROR', issues[0]!.message, issues);
}

const forbid = () => new AppError('FORBIDDEN', 'You do not have permission to do that');

export const tripsService = {
  /** Trip + owner membership in one transaction. Default budget is added with Phase 5. */
  async create(actor: Actor, input: CreateTripInput): Promise<TripWithMembership> {
    assertDates(input);
    return db.$transaction(async (tx) => {
      const trip = await repo.create(
        {
          id: uuidv7(),
          name: input.name,
          description: input.description ?? null,
          startDate: fromIsoDate(input.startDate),
          endDate: fromIsoDate(input.endDate),
          currency: input.currency,
          createdBy: actor.userId,
        },
        tx,
      );
      const owner = await membershipService.createOwner(tx, trip.id, actor.userId);
      await auditService.record(tx, actor, {
        tripId: trip.id,
        action: 'trip.create',
        entityType: 'Trip',
        entityId: trip.id,
        after: toTripDto(trip),
      });
      return { trip: toTripDto(trip), membership: toMembershipDto(owner), counts: { members: 1 } };
    });
  },

  async list(actor: Actor, status?: TripStatus): Promise<TripWithMembership[]> {
    const rows = await repo.listForUser(actor.userId, status);
    return rows.map(({ trip, ...m }) => ({
      trip: toTripDto(trip),
      membership: toMembershipDto(m),
      counts: { members: trip._count.members },
    }));
  },

  async get(ctx: TripActor): Promise<TripWithMembership> {
    return {
      trip: toTripDto(ctx.member.trip),
      membership: toMembershipDto(ctx.member),
      counts: { members: await membershipService.countActive(ctx.member.tripId) },
    };
  },

  async update(ctx: TripActor, input: UpdateTripInput) {
    if (!can(ctx.member.role, 'trip.edit')) throw forbid();
    assertTripWritable(ctx);
    const before = ctx.member.trip;
    // Re-check the merged range (a PATCH may send only one end).
    const start = input.startDate ?? isoDate(before.startDate);
    const end = input.endDate ?? isoDate(before.endDate);
    const changed = {
      startDate: input.startDate !== undefined && input.startDate !== isoDate(before.startDate),
      endDate: input.endDate !== undefined && input.endDate !== isoDate(before.endDate),
    };
    assertDates({ startDate: start, endDate: end }, changed);
    // Shrinking the range must not strand planned stops or dated destinations.
    if (changed.startDate || changed.endDate) {
      const stranded = await repo.countOutsideRange(
        before.id,
        fromIsoDate(start),
        fromIsoDate(end),
      );
      if (stranded.items || stranded.destinations)
        throw new AppError('CONFLICT', 'Some plans fall outside the new dates', [
          ...(stranded.items
            ? [
                {
                  path: 'startDate',
                  message: `${stranded.items} itinerary stop(s) are outside the new dates — move or remove them first`,
                },
              ]
            : []),
          ...(stranded.destinations
            ? [
                {
                  path: 'startDate',
                  message: `${stranded.destinations} destination(s) have dates outside the new range`,
                },
              ]
            : []),
        ]);
    }
    // DB CHECK enforces the 90-day cap; surfaced as a 400 via mapping below.
    const after = await db
      .$transaction(async (tx) => {
        const t = await repo.update(
          before.id,
          {
            ...input,
            ...(input.startDate ? { startDate: fromIsoDate(input.startDate) } : {}),
            ...(input.endDate ? { endDate: fromIsoDate(input.endDate) } : {}),
          },
          tx,
        );
        await auditService.record(tx, ctx, {
          tripId: before.id,
          action: 'trip.update',
          entityType: 'Trip',
          entityId: before.id,
          before: toTripDto(before),
          after: toTripDto(t),
        });
        return t;
      })
      .catch((err: unknown) => {
        if (/trips_max_length/.test(String(err)))
          throw new AppError('VALIDATION_ERROR', 'Trips can be at most 90 days long', [
            { path: 'endDate', message: 'Trips can be at most 90 days long' },
          ]);
        throw err;
      });
    return { trip: toTripDto(after) };
  },

  async archive(ctx: TripActor) {
    if (!can(ctx.member.role, 'trip.archive')) throw forbid();
    if (ctx.member.trip.status === 'archived') return { trip: toTripDto(ctx.member.trip) };
    const after = await db.$transaction(async (tx) => {
      const t = await repo.update(
        ctx.member.tripId,
        { status: 'archived', archivedAt: new Date() },
        tx,
      );
      await auditService.record(tx, ctx, {
        tripId: t.id,
        action: 'trip.archive',
        entityType: 'Trip',
        entityId: t.id,
        before: toTripDto(ctx.member.trip),
        after: toTripDto(t),
      });
      return t;
    });
    return { trip: toTripDto(after) };
  },
};
