import type { RouteStop } from '@rendezvous/shared';
import { z } from 'zod';
import { config } from '../../lib/config.js';
import { cached } from '../insights/insights.sources.js';
import type { Matrix } from './plan.model.js';

/** Road distance/time matrix from OSRM (one call). null when routing is unavailable. */
export function roadMatrix(stops: RouteStop[]): Promise<Matrix | null> {
  const coords = stops.map((s) => `${s.longitude.toFixed(5)},${s.latitude.toFixed(5)}`).join(';');
  return cached(`osrm:${coords}`, 30 * 86_400_000, async () => {
    const res = await fetch(
      `${config.OSRM_URL}/table/v1/driving/${coords}?annotations=duration,distance`,
      {
        signal: AbortSignal.timeout(8_000),
        headers: { 'User-Agent': 'rendezvous-trip-planner/0.1' },
      },
    );
    if (!res.ok) throw new Error(`osrm ${res.status}`);
    const cell = z.array(z.array(z.number().nullable()));
    const b = z
      .object({ code: z.literal('Ok'), durations: cell, distances: cell })
      .parse(await res.json());
    // An unreachable pair (null) means the matrix can't be trusted for ordering.
    if ([...b.durations, ...b.distances].some((row) => row.some((v) => v === null))) return null;
    return {
      km: b.distances.map((r) => r.map((m) => m! / 1000)),
      hours: b.durations.map((r) => r.map((s) => s! / 3600)),
    };
  }).catch(() => null);
}
