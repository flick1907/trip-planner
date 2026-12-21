import type { Place } from '@rendezvous/shared';
import { z } from 'zod';
import { config } from '../../lib/config.js';
import { cached } from '../insights/insights.sources.js';

export type DayRouteRaw = {
  legs: { distanceM: number; durationS: number }[];
  geometry: [number, number][];
};

const coordsOf = (ps: Place[]) =>
  ps.map((p) => `${p.longitude.toFixed(5)},${p.latitude.toFixed(5)}`).join(';');

/**
 * One OSRM /route call per day: per-leg distance/time plus the road line.
 * Returns 'no_route' when OSRM can't connect the stops, null when the router is unavailable.
 */
export function roadRoute(places: Place[]): Promise<DayRouteRaw | 'no_route' | null> {
  const coords = coordsOf(places);
  return cached<DayRouteRaw | 'no_route'>(`osrm-route:${coords}`, 30 * 86_400_000, async () => {
    const res = await fetch(
      `${config.OSRM_URL}/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=false`,
      {
        signal: AbortSignal.timeout(8_000),
        headers: { 'User-Agent': 'rendezvous-trip-planner/0.1' },
      },
    );
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    if (body?.code === 'NoRoute') return 'no_route';
    if (!res.ok) throw new Error(`osrm ${res.status}`);
    const b = z
      .object({
        code: z.literal('Ok'),
        routes: z
          .array(
            z.object({
              geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])) }),
              legs: z.array(z.object({ distance: z.number(), duration: z.number() })),
            }),
          )
          .min(1),
      })
      .parse(body);
    const r = b.routes[0]!;
    return {
      legs: r.legs.map((l) => ({
        distanceM: Math.round(l.distance),
        durationS: Math.round(l.duration),
      })),
      geometry: r.geometry.coordinates,
    };
  });
}
