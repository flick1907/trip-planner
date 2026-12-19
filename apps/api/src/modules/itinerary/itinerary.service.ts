import {
  canEditItinerary,
  durationMatches,
  timesOverlap,
  keyBetween,
  type CreateItineraryItemInput,
  type Itinerary,
  type ItineraryItem,
  type MoveItineraryItemInput,
  type UpdateItineraryItemInput,
} from '@rendezvous/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { TripActor } from '../../lib/actor.js';
import { serializable, type Tx } from '../../lib/db.js';
import { fromIsoDate, isoDate } from '../../lib/dto.js';
import { today } from '../../lib/clock.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { auditService } from '../audit/audit.service.js';
import { assertTripWritable } from '../membership/membership.service.js';
import { itineraryRepository as repo, type itemInclude } from './itinerary.repository.js';

type Row = Prisma.ItineraryItemGetPayload<{ include: typeof itemInclude }>;
type PlaceRow = NonNullable<Row['place']>;

const placeDto = (p: PlaceRow) => ({
  id: p.id,
  name: p.name,
  address: p.address,
  latitude: Number(p.latitude),
  longitude: Number(p.longitude),
  provider: p.provider,
  source: p.source,
});

/** Item amounts are in the trip currency (OPEN Q3), so the DTO takes it from the trip. */
export const toItemDto = (r: Row, currency: string): ItineraryItem => {
  const place = r.place ?? r.destination?.place ?? null;
  return {
    id: r.id,
    date: isoDate(r.day.date),
    title: r.title,
    destinationId: r.destinationId,
    place: place && placeDto(place),
    startTime: r.startTime,
    endTime: r.endTime,
    durationMinutes: r.durationMinutes,
    position: r.position,
    estimatedCostMinor: r.estimatedCostMinor === null ? null : Number(r.estimatedCostMinor),
    currency: r.estimatedCostMinor === null ? null : currency,
    includeInBudget: r.includeInBudget,
    status: r.status,
    notes: r.notes,
    version: r.version,
    createdByMemberId: r.createdByMemberId,
    updatedAt: r.updatedAt.toISOString(),
  };
};

const DAY = 86_400_000;
const notFound = () => new AppError('NOT_FOUND', 'Itinerary item not found');
const forbid = () => new AppError('FORBIDDEN', 'You do not have permission to do that');
const invalid = (path: string, message: string) =>
  new AppError('VALIDATION_ERROR', message, [{ path, message }]);

function dayNumber(ctx: TripActor, date: string) {
  const n = Math.round((Date.parse(date) - ctx.member.trip.startDate.getTime()) / DAY) + 1;
  if (date < isoDate(ctx.member.trip.startDate) || date > isoDate(ctx.member.trip.endDate))
    throw invalid('date', 'Date is outside the trip');
  if (date < today()) throw invalid('date', 'That day has already passed');
  return n;
}

/** D-027: timed stops on one day may not overlap; a given duration must match start/end. */
async function assertSchedule(
  tx: Tx,
  dayId: string,
  v: { startTime?: string | null; endTime?: string | null; durationMinutes?: number | null },
  selfId?: string,
) {
  if (
    v.startTime &&
    v.endTime &&
    v.durationMinutes &&
    !durationMatches(v.startTime, v.endTime, v.durationMinutes)
  )
    throw invalid('durationMinutes', 'Duration does not match the start and end times');
  if (!v.startTime || !v.endTime) return;
  const mine = { start: v.startTime, end: v.endTime };
  for (const o of await repo.timed(dayId, tx))
    if (o.id !== selfId && timesOverlap(mine, { start: o.startTime!, end: o.endTime! }))
      throw new AppError(
        'VALIDATION_ERROR',
        `Overlaps with "${o.title}" (${o.startTime}–${o.endTime})`,
        [{ path: 'startTime', message: `Overlaps with "${o.title}"` }],
      );
}
const isEditor = (ctx: TripActor) =>
  canEditItinerary(ctx.member.role, ctx.member.trip.itineraryEditPolicy);
/** Editors change anything; under the `admins` policy members may only touch their own proposals. */
function assertCanChange(ctx: TripActor, item: Row) {
  if (isEditor(ctx)) return;
  if (item.status !== 'proposed' || item.createdByMemberId !== ctx.member.id) throw forbid();
}

/** Position between neighbours in `dayId`; with no anchor the item goes last. */
async function positionIn(
  tx: Tx,
  dayId: string,
  opts: { afterItemId?: string; beforeItemId?: string; selfId?: string },
) {
  const list = (await repo.positions(dayId, tx)).filter((p) => p.id !== opts.selfId);
  const idx = (id: string, path: string) => {
    const i = list.findIndex((p) => p.id === id);
    if (i < 0) throw invalid(path, 'Anchor item is not on that day');
    return i;
  };
  let lo: number;
  if (opts.afterItemId) lo = idx(opts.afterItemId, 'afterItemId');
  else if (opts.beforeItemId) lo = idx(opts.beforeItemId, 'beforeItemId') - 1;
  else lo = list.length - 1;
  if (opts.afterItemId && opts.beforeItemId && idx(opts.beforeItemId, 'beforeItemId') !== lo + 1)
    throw invalid('beforeItemId', 'afterItemId and beforeItemId must be adjacent');
  return keyBetween(list[lo]?.position ?? null, list[lo + 1]?.position ?? null);
}

export const itineraryService = {
  async get(ctx: TripActor): Promise<Itinerary> {
    const [days, items] = await Promise.all([
      repo.days(ctx.member.tripId),
      repo.items(ctx.member.tripId),
    ]);
    const byDate = new Map(days.map((d) => [isoDate(d.date), d]));
    const start = ctx.member.trip.startDate.getTime();
    const count = Math.round((ctx.member.trip.endDate.getTime() - start) / DAY) + 1;
    const dtos = items.map((r) => toItemDto(r, ctx.member.trip.currency));
    return {
      canEdit: isEditor(ctx),
      days: Array.from({ length: count }, (_, i) => {
        const date = isoDate(new Date(start + i * DAY));
        return {
          date,
          dayNumber: i + 1,
          notes: byDate.get(date)?.notes ?? null,
          items: dtos.filter((it) => it.date === date),
        };
      }),
    };
  },

  async create(ctx: TripActor, date: string, input: CreateItineraryItemInput) {
    assertTripWritable(ctx);
    const n = dayNumber(ctx, date);
    return serializable(async (tx) => {
      if (
        input.destinationId &&
        !(await repo.destinationInTrip(ctx.member.tripId, input.destinationId, tx))
      )
        throw invalid('destinationId', 'Destination not found in this trip');
      if (input.placeId && !(await repo.placeExists(input.placeId, tx)))
        throw invalid('placeId', 'Place not found');
      const day = await repo.upsertDay(
        { id: uuidv7(), tripId: ctx.member.tripId, date: fromIsoDate(date), dayNumber: n },
        tx,
      );
      await assertSchedule(tx, day.id, input);
      const { afterItemId, ...fields } = input;
      const row = await repo.create(
        {
          ...fields,
          id: uuidv7(),
          dayId: day.id,
          tripId: ctx.member.tripId,
          position: await positionIn(tx, day.id, { afterItemId }),
          status: isEditor(ctx) ? 'planned' : 'proposed',
          createdByMemberId: ctx.member.id,
          updatedByMemberId: ctx.member.id,
        },
        tx,
      );
      const dto = toItemDto(row, ctx.member.trip.currency);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'itinerary.item.create',
        entityType: 'ItineraryItem',
        entityId: row.id,
        after: dto,
      });
      return dto;
    });
  },

  async update(ctx: TripActor, id: string, input: UpdateItineraryItemInput) {
    assertTripWritable(ctx);
    const current = await repo.findItem(ctx.member.tripId, id);
    if (!current) throw notFound();
    assertCanChange(ctx, current);
    if (input.status === 'planned' && current.status !== 'planned' && !isEditor(ctx))
      throw forbid();
    const start = input.startTime === undefined ? current.startTime : input.startTime;
    const end = input.endTime === undefined ? current.endTime : input.endTime;
    if (start && end && end <= start)
      throw invalid('endTime', 'End time must be after the start time');
    if (isoDate(current.day.date) < today()) throw invalid('date', 'That day has already passed');
    const { version, ...fields } = input;
    return serializable(async (tx) => {
      const duration =
        input.durationMinutes === undefined ? current.durationMinutes : input.durationMinutes;
      await assertSchedule(
        tx,
        current.dayId,
        { startTime: start, endTime: end, durationMinutes: duration },
        id,
      );
      const ok = await repo.updateIfVersion(
        ctx.member.tripId,
        id,
        version,
        { ...fields, updatedByMemberId: ctx.member.id },
        tx,
      );
      const after = await repo.findItem(ctx.member.tripId, id, tx);
      if (!after) throw notFound();
      if (!ok)
        throw new AppError('VERSION_CONFLICT', 'Someone else changed this item', {
          current: toItemDto(after, ctx.member.trip.currency),
        });
      const dto = toItemDto(after, ctx.member.trip.currency);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'itinerary.item.update',
        entityType: 'ItineraryItem',
        entityId: id,
        before: toItemDto(current, ctx.member.trip.currency),
        after: dto,
      });
      return dto;
    });
  },

  async move(ctx: TripActor, id: string, input: MoveItineraryItemInput) {
    assertTripWritable(ctx);
    const n = dayNumber(ctx, input.toDate);
    if (input.afterItemId === id || input.beforeItemId === id)
      throw invalid('afterItemId', 'Cannot anchor an item to itself');
    const current = await repo.findItem(ctx.member.tripId, id);
    if (!current) throw notFound();
    assertCanChange(ctx, current);
    return serializable(async (tx) => {
      const day = await repo.upsertDay(
        { id: uuidv7(), tripId: ctx.member.tripId, date: fromIsoDate(input.toDate), dayNumber: n },
        tx,
      );
      await assertSchedule(tx, day.id, current, id); // it keeps its times on the new day
      const position = await positionIn(tx, day.id, { ...input, selfId: id });
      const ok = await repo.updateIfVersion(
        ctx.member.tripId,
        id,
        input.version,
        { dayId: day.id, position, updatedByMemberId: ctx.member.id },
        tx,
      );
      const after = await repo.findItem(ctx.member.tripId, id, tx);
      if (!after) throw notFound();
      if (!ok)
        throw new AppError('VERSION_CONFLICT', 'Someone else changed this item', {
          current: toItemDto(after, ctx.member.trip.currency),
        });
      const dto = toItemDto(after, ctx.member.trip.currency);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'itinerary.item.move',
        entityType: 'ItineraryItem',
        entityId: id,
        before: toItemDto(current, ctx.member.trip.currency),
        after: dto,
      });
      return dto;
    });
  },

  async remove(ctx: TripActor, id: string, version: number) {
    assertTripWritable(ctx);
    const current = await repo.findItem(ctx.member.tripId, id);
    if (!current) throw notFound();
    assertCanChange(ctx, current);
    await serializable(async (tx) => {
      const ok = await repo.updateIfVersion(
        ctx.member.tripId,
        id,
        version,
        { deletedAt: new Date(), updatedByMemberId: ctx.member.id },
        tx,
      );
      if (!ok) {
        const after = await repo.findItem(ctx.member.tripId, id, tx);
        if (!after) throw notFound();
        throw new AppError('VERSION_CONFLICT', 'Someone else changed this item', {
          current: toItemDto(after, ctx.member.trip.currency),
        });
      }
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'itinerary.item.delete',
        entityType: 'ItineraryItem',
        entityId: id,
        before: toItemDto(current, ctx.member.trip.currency),
      });
    });
  },
};
