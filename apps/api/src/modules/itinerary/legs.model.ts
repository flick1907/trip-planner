import {
  COMFORT_DAY_MIN,
  DAY_WINDOW_MIN,
  type DayFeasibility,
  type ItineraryItem,
  type Leg,
  type LegConflict,
} from '@rendezvous/shared';

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Minutes an item occupies: end − start, else its duration; null when unknown. */
export const itemMinutes = (i: ItineraryItem) =>
  i.startTime && i.endTime ? toMin(i.endTime) - toMin(i.startTime) : (i.durationMinutes ?? null);

/**
 * Can this day be done? Activity + travel against the waking window, and whether travel makes
 * the traveller late for the next timed stop. Pure; travel unknown → level "unknown" unless already over.
 */
export function feasibility(items: ItineraryItem[], legs: Leg[]): DayFeasibility {
  const mins = items.map(itemMinutes);
  const activityMin = mins.reduce<number>((n, m) => n + (m ?? 0), 0);
  const untimedItems = mins.filter((m) => m === null).length;
  const routed = legs.every((l) => l.durationS !== null);
  const travelMin = routed ? Math.round(legs.reduce((n, l) => n + l.durationS! / 60, 0)) : null;

  const byId = new Map(items.map((i) => [i.id, i]));
  const conflicts: LegConflict[] = [];
  for (const l of legs) {
    const a = byId.get(l.fromItemId);
    const b = byId.get(l.toItemId);
    if (!a?.startTime || !b?.startTime || l.durationS === null) continue;
    const aEnd = a.endTime ? toMin(a.endTime) : toMin(a.startTime) + (a.durationMinutes ?? 0);
    const late = Math.round(aEnd + l.durationS / 60 - toMin(b.startTime));
    if (late > 0) conflicts.push({ fromItemId: a.id, toItemId: b.id, lateByMin: late });
  }

  const total = activityMin + (travelMin ?? 0);
  const level =
    total > DAY_WINDOW_MIN || conflicts.length
      ? 'overloaded'
      : travelMin === null && legs.length
        ? 'unknown'
        : total > COMFORT_DAY_MIN
          ? 'tight'
          : 'ok';
  return { level, activityMin, travelMin, untimedItems, conflicts, provenance: 'calculated' };
}
