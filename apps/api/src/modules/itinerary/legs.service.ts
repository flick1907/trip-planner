import type { DayRoute, ItineraryLegs, Leg } from '@rendezvous/shared';
import type { TripActor } from '../../lib/actor.js';
import { feasibility } from './legs.model.js';
import { roadRoute } from './legs.sources.js';
import { itineraryService } from './itinerary.service.js';

export const legsService = {
  /** Road legs between consecutive placed items of each day (or one day). D-034. */
  async get(ctx: TripActor, date?: string): Promise<ItineraryLegs> {
    const it = await itineraryService.get(ctx);
    const days = it.days.filter((d) => !date || d.date === date);
    let routed = false;
    const out = await Promise.all(
      days.map(async (d): Promise<DayRoute> => {
        const stops = d.items.filter((i) => i.place);
        const pairs = stops.slice(1).map((b, k) => [stops[k]!, b] as const);
        const raw = pairs.length ? await roadRoute(stops.map((s) => s.place!)) : null;
        if (raw && raw !== 'no_route') routed = true;
        const legs: Leg[] = pairs.map(([a, b], k) => {
          const l = raw && raw !== 'no_route' ? raw.legs[k] : undefined;
          return {
            fromItemId: a.id,
            toItemId: b.id,
            distanceM: l?.distanceM ?? null,
            durationS: l?.durationS ?? null,
            mode: 'driving',
            status: l ? 'ok' : raw === 'no_route' ? 'no_route' : 'unavailable',
            source: l ? 'external_api' : null,
          };
        });
        const ok = raw && raw !== 'no_route' ? raw : null;
        return {
          date: d.date,
          dayNumber: d.dayNumber,
          stopIds: stops.map((s) => s.id),
          legs,
          geometry: ok?.geometry ?? null,
          totals: ok
            ? {
                distanceM: ok.legs.reduce((n, l) => n + l.distanceM, 0),
                durationS: ok.legs.reduce((n, l) => n + l.durationS, 0),
              }
            : null,
          feasibility: feasibility(d.items, legs),
        };
      }),
    );
    return { days: out, provider: routed ? 'osrm' : null, liveTraffic: false };
  },
};
