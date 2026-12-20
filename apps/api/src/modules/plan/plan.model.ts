import type { RouteLeg, RouteOrder, RoutePlan, RouteStop } from '@rendezvous/shared';

// D-031 route model (pure). Thresholds are model parameters, documented in DECISIONS.
export const HECTIC_HOURS_PER_DAY = 4;
export const RELAXED_HOURS_PER_DAY = 2;
export const LONG_LEG_HOURS = 7;

export type Matrix = { km: number[][]; hours: number[][] };
const r1 = (n: number) => Math.round(n * 10) / 10;

export function orderOf(
  stops: RouteStop[],
  idx: number[],
  m: Matrix,
  roundTrip: boolean,
): RouteOrder {
  const path = roundTrip ? [...idx, idx[0]!] : idx;
  const legs: RouteLeg[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    legs.push({
      from: stops[a]!.id,
      to: stops[b]!.id,
      distanceKm: r1(m.km[a]![b]!),
      driveHours: r1(m.hours[a]![b]!),
    });
  }
  return {
    stops: idx.map((i) => stops[i]!),
    legs,
    totalKm: r1(legs.reduce((s, l) => s + l.distanceKm, 0)),
    totalDriveHours: r1(legs.reduce((s, l) => s + l.driveHours, 0)),
  };
}

/** Visiting order with the least driving. Exact for ≤ 8 stops; index 0 stays first when `fixFirst`. */
export function bestOrder(n: number, hours: number[][], fixFirst: boolean, roundTrip: boolean) {
  const cost = (p: number[]) => {
    let c = 0;
    for (let i = 1; i < p.length; i++) c += hours[p[i - 1]!]![p[i]!]!;
    return roundTrip ? c + hours[p.at(-1)!]![p[0]!]! : c;
  };
  const rest = Array.from({ length: n }, (_, i) => i).slice(fixFirst ? 1 : 0);
  let best = Array.from({ length: n }, (_, i) => i);
  let bestCost = cost(best);
  if (n > 9) return best; // shortcut: exhaustive search only; > 8 stops keeps the added order
  const permute = (prefix: number[], left: number[]) => {
    if (!left.length) {
      const p = fixFirst ? [0, ...prefix] : prefix;
      const c = cost(p);
      if (c < bestCost - 1e-9) [best, bestCost] = [p, c];
      return;
    }
    left.forEach((x, i) => permute([...prefix, x], [...left.slice(0, i), ...left.slice(i + 1)]));
  };
  permute([], rest);
  return best;
}

/** Pace counts only drives between the trip's places; getting there from home is a separate (train/flight) question. */
export function pace(
  order: RouteOrder,
  days: number,
  destinations: number,
): NonNullable<RoutePlan['pace']> {
  const local = order.legs.filter((l) => l.from !== 'origin' && l.to !== 'origin');
  const hours = local.reduce((s, l) => s + l.driveHours, 0);
  const perDay = days > 0 ? hours / days : hours;
  return {
    days,
    stops: destinations,
    driveHoursPerDay: r1(perDay),
    level:
      perDay >= HECTIC_HOURS_PER_DAY
        ? 'hectic'
        : perDay <= RELAXED_HOURS_PER_DAY
          ? 'relaxed'
          : 'balanced',
    longLegs: local.filter((l) => l.driveHours > LONG_LEG_HOURS),
    nightsPerStop: destinations ? r1(Math.max(0, days - 1) / destinations) : 0,
  };
}

/** Getting there and back from home (where train/flight fares apply). */
export const homeLegs = (order: RouteOrder) =>
  order.legs.filter((l) => l.from === 'origin' || l.to === 'origin');

/** Fallback when routing is down: straight line × 1.35 (typical Indian road detour), 45 km/h hill/plain mix. */
export function straightLineMatrix(stops: RouteStop[]): Matrix {
  const hav = (a: RouteStop, b: RouteStop) => {
    const rad = Math.PI / 180;
    const dLat = (b.latitude - a.latitude) * rad;
    const dLng = (b.longitude - a.longitude) * rad;
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };
  const km = stops.map((a) => stops.map((b) => hav(a, b) * 1.35));
  return { km, hours: km.map((row) => row.map((k) => k / 45)) };
}
