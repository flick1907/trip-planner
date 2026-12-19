import {
  can,
  type CreateDestinationInput,
  type Destination,
  type DestinationCategory,
  type DestinationStatus,
  type UpdateDestinationInput,
} from '@rendezvous/shared';
import type { Destination as Row, Place } from '../../generated/prisma/client.js';
import type { TripActor } from '../../lib/actor.js';
import { db } from '../../lib/db.js';
import { fromIsoDate, isoDate } from '../../lib/dto.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { auditService } from '../audit/audit.service.js';
import { assertTripWritable } from '../membership/membership.service.js';
import { placesService } from '../places/places.service.js';
import { destinationsRepository as repo } from './destinations.repository.js';

type RowWithPlace = Row & { place: Place };

export const toDestinationDto = (d: RowWithPlace): Destination => ({
  id: d.id,
  title: d.title,
  category: d.category,
  description: d.description,
  estimatedCostMinor: d.estimatedCostMinor === null ? null : Number(d.estimatedCostMinor),
  currency: d.currency,
  startDate: d.startDate ? isoDate(d.startDate) : null,
  endDate: d.endDate ? isoDate(d.endDate) : null,
  notes: d.notes,
  status: d.status,
  alternativeToId: d.alternativeToId,
  suggestedByMemberId: d.suggestedByMemberId,
  confirmedByMemberId: d.confirmedByMemberId,
  confirmedAt: d.confirmedAt?.toISOString() ?? null,
  version: d.version,
  createdAt: d.createdAt.toISOString(),
  place: {
    id: d.place.id,
    name: d.place.name,
    address: d.place.address,
    latitude: Number(d.place.latitude),
    longitude: Number(d.place.longitude),
    provider: d.place.provider,
    source: d.place.source,
  },
});

const notFound = () => new AppError('NOT_FOUND', 'Destination not found');
/** D-027: a destination's dates must sit inside the trip. */
function assertWithinTrip(
  ctx: TripActor,
  start: string | null | undefined,
  end: string | null | undefined,
) {
  const s = isoDate(ctx.member.trip.startDate);
  const e = isoDate(ctx.member.trip.endDate);
  for (const [path, d] of [
    ['startDate', start],
    ['endDate', end],
  ] as const)
    if (d && (d < s || d > e))
      throw new AppError('VALIDATION_ERROR', 'Dates must be within the trip', [
        { path, message: `Pick a date between ${s} and ${e}` },
      ]);
}
const forbid = () => new AppError('FORBIDDEN', 'You do not have permission to do that');
const optDate = (s: string | null | undefined) =>
  s === undefined ? undefined : s === null ? null : fromIsoDate(s);

async function assertAlternative(
  ctx: TripActor,
  alternativeToId: string | null | undefined,
  selfId?: string,
) {
  if (!alternativeToId) return;
  if (alternativeToId === selfId)
    throw new AppError('VALIDATION_ERROR', 'A destination cannot be an alternative to itself', [
      { path: 'alternativeToId', message: 'Choose a different destination' },
    ]);
  if (!(await repo.findInTrip(ctx.member.tripId, alternativeToId)))
    throw new AppError('VALIDATION_ERROR', 'Alternative not found in this trip', [
      { path: 'alternativeToId', message: 'Not found in this trip' },
    ]);
}

export const destinationsService = {
  async create(ctx: TripActor, input: CreateDestinationInput) {
    assertTripWritable(ctx);
    assertWithinTrip(ctx, input.startDate, input.endDate);
    await assertAlternative(ctx, input.alternativeToId);
    return db.$transaction(async (tx) => {
      const placeId = await placesService.resolve(tx, input.place);
      const row = await repo.create(
        {
          id: uuidv7(),
          tripId: ctx.member.tripId,
          placeId,
          title: input.title,
          category: input.category,
          description: input.description ?? null,
          estimatedCostMinor: input.estimatedCostMinor ?? null,
          // MVP: amounts are in the trip currency (OPEN Q3).
          currency: input.estimatedCostMinor !== undefined ? ctx.member.trip.currency : null,
          startDate: optDate(input.startDate) ?? null,
          endDate: optDate(input.endDate) ?? null,
          notes: input.notes ?? null,
          alternativeToId: input.alternativeToId ?? null,
          suggestedByMemberId: ctx.member.id,
        },
        tx,
      );
      const dto = toDestinationDto(row);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'destination.create',
        entityType: 'Destination',
        entityId: row.id,
        after: dto,
      });
      return dto;
    });
  },

  async list(
    ctx: TripActor,
    q: {
      status?: DestinationStatus;
      category?: DestinationCategory;
      cursor?: string;
      limit: number;
    },
  ) {
    const rows = await repo.list(ctx.member.tripId, q);
    const hasMore = rows.length > q.limit;
    const page = rows.slice(0, q.limit);
    return {
      data: page.map(toDestinationDto),
      meta: { hasMore, ...(hasMore ? { nextCursor: page.at(-1)!.id } : {}) },
    };
  },

  async update(ctx: TripActor, id: string, input: UpdateDestinationInput) {
    assertTripWritable(ctx);
    const current = await repo.findInTrip(ctx.member.tripId, id);
    if (!current) throw notFound();
    const isAuthor = current.suggestedByMemberId === ctx.member.id;
    if (!isAuthor && !can(ctx.member.role, 'destination.editAny')) throw forbid();
    // Only owner/admin may confirm or un-confirm (PRODUCT_SPEC §B).
    const touchesConfirmed =
      input.status !== undefined &&
      input.status !== current.status &&
      (input.status === 'confirmed' || current.status === 'confirmed');
    if (touchesConfirmed && !can(ctx.member.role, 'destination.confirm'))
      throw new AppError('FORBIDDEN', 'Only an organiser can confirm a destination');
    await assertAlternative(ctx, input.alternativeToId, id);

    const start =
      input.startDate === undefined
        ? current.startDate && isoDate(current.startDate)
        : input.startDate;
    const end =
      input.endDate === undefined ? current.endDate && isoDate(current.endDate) : input.endDate;
    assertWithinTrip(ctx, start, end);
    if (start && end && end < start)
      throw new AppError('VALIDATION_ERROR', 'End date must be on or after the start date', [
        { path: 'endDate', message: 'End date must be on or after the start date' },
      ]);

    const { version, ...fields } = input;
    return db.$transaction(async (tx) => {
      const ok = await repo.updateIfVersion(
        ctx.member.tripId,
        id,
        version,
        {
          ...fields,
          startDate: optDate(input.startDate),
          endDate: optDate(input.endDate),
          ...(input.estimatedCostMinor !== undefined
            ? { currency: input.estimatedCostMinor === null ? null : ctx.member.trip.currency }
            : {}),
          ...(touchesConfirmed
            ? input.status === 'confirmed'
              ? { confirmedByMemberId: ctx.member.id, confirmedAt: new Date() }
              : { confirmedByMemberId: null, confirmedAt: null }
            : {}),
        },
        tx,
      );
      const after = await repo.findInTrip(ctx.member.tripId, id, tx);
      if (!after) throw notFound();
      if (!ok)
        throw new AppError('VERSION_CONFLICT', 'Someone else changed this destination', {
          current: toDestinationDto(after),
        });
      const dto = toDestinationDto(after);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'destination.update',
        entityType: 'Destination',
        entityId: id,
        before: toDestinationDto(current),
        after: dto,
      });
      return dto;
    });
  },

  async remove(ctx: TripActor, id: string) {
    assertTripWritable(ctx);
    const current = await repo.findInTrip(ctx.member.tripId, id);
    if (!current) throw notFound();
    if (
      current.suggestedByMemberId !== ctx.member.id &&
      !can(ctx.member.role, 'destination.editAny')
    )
      throw forbid();
    // TODO(Phase 4): block when the destination is an option in an open poll (API spec).
    await db.$transaction(async (tx) => {
      await tx.destination.update({
        where: { id, tripId: ctx.member.tripId },
        data: { deletedAt: new Date() },
      });
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'destination.delete',
        entityType: 'Destination',
        entityId: id,
        before: toDestinationDto(current),
      });
    });
  },
};
