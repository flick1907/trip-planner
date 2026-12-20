import type { MyPlan, MyPlanInput, RoutePlan, RouteStop } from '@rendezvous/shared';
import type { TripActor } from '../../lib/actor.js';
import { isoDate } from '../../lib/dto.js';
import { uuidv7 } from '../../lib/id.js';
import { bestOrder, homeLegs, orderOf, pace, straightLineMatrix } from './plan.model.js';
import { planRepository as repo } from './plan.repository.js';
import { roadMatrix } from './plan.sources.js';

type Row = NonNullable<Awaited<ReturnType<typeof repo.mine>>>;
const toDto = (r: Row): MyPlan => ({
  maxTotalMinor: Number(r.maxTotalMinor),
  note: r.note,
  origin:
    r.originName !== null && r.originLat !== null && r.originLng !== null
      ? { name: r.originName, latitude: r.originLat, longitude: r.originLng }
      : null,
  updatedAt: r.updatedAt.toISOString(),
});

export const planService = {
  async mine(ctx: TripActor): Promise<MyPlan | null> {
    const r = await repo.mine(ctx.member.id);
    return r && toDto(r);
  },

  async saveMine(ctx: TripActor, input: MyPlanInput): Promise<MyPlan> {
    const origin =
      input.origin === undefined
        ? {}
        : {
            originName: input.origin?.name ?? null,
            originLat: input.origin?.latitude ?? null,
            originLng: input.origin?.longitude ?? null,
          };
    const r = await repo.upsert(uuidv7(), ctx.member.tripId, ctx.member.id, {
      maxTotalMinor: BigInt(input.maxTotalMinor),
      note: input.note ?? null,
      ...origin,
    });
    return toDto(r);
  },

  /** D-031: my route through the group's places — distances, best order, pace, budget per day. */
  async routePlan(ctx: TripActor): Promise<RoutePlan> {
    const [mine, rows] = await Promise.all([this.mine(ctx), repo.routeStops(ctx.member.tripId)]);
    const trip = ctx.member.trip;
    const days =
      Math.round(
        (Date.parse(isoDate(trip.endDate)) - Date.parse(isoDate(trip.startDate))) / 86_400_000,
      ) + 1;
    const origin = mine?.origin ?? null;
    const stops: RouteStop[] = [
      ...(origin ? [{ id: 'origin', ...origin }] : []),
      ...rows.map((d) => ({
        id: d.id,
        name: d.title,
        latitude: Number(d.place.latitude),
        longitude: Number(d.place.longitude),
      })),
    ];
    const budget = mine && {
      totalMinor: mine.maxTotalMinor,
      perDayMinor: Math.floor(mine.maxTotalMinor / days),
      transport: null,
      faresConnected: false as const,
    };
    if (stops.length < 2)
      return {
        asAdded: null,
        optimized: null,
        getThere: null,
        pace: null,
        budget,
        origin,
        source: 'osrm',
        provenance: 'calculated',
      };

    const road = await roadMatrix(stops);
    const m = road ?? straightLineMatrix(stops);
    const roundTrip = !!origin;
    const idx = stops.map((_, i) => i);
    const asAdded = orderOf(stops, idx, m, roundTrip);
    const best = orderOf(
      stops,
      bestOrder(stops.length, m.hours, roundTrip, roundTrip),
      m,
      roundTrip,
    );
    const savesHours = Math.round((asAdded.totalDriveHours - best.totalDriveHours) * 10) / 10;
    const chosen = savesHours >= 0.5 ? best : asAdded;
    const home = homeLegs(chosen);
    const r1 = (n: number) => Math.round(n * 10) / 10;
    return {
      asAdded,
      // Only worth suggesting if it saves at least half an hour of driving.
      optimized:
        savesHours >= 0.5
          ? { ...best, savesHours, savesKm: Math.round(asAdded.totalKm - best.totalKm) }
          : null,
      getThere: origin
        ? {
            legs: home,
            totalKm: r1(home.reduce((t, l) => t + l.distanceKm, 0)),
            totalDriveHours: r1(home.reduce((t, l) => t + l.driveHours, 0)),
          }
        : null,
      pace: pace(chosen, days, rows.length),
      budget,
      origin,
      source: road ? 'osrm' : 'straight_line',
      provenance: 'calculated',
    };
  },
};
