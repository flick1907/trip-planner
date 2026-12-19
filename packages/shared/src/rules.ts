// D-027 strict planning rules. Pure + clock-injected: the API enforces them, forms mirror them.
import { MAX_TRIP_DAYS } from './trips.js';

export const MAX_PLANNING_HORIZON_DAYS = 730; // trips may start at most ~2 years ahead
export const MIN_TRIP_NIGHTS = 1; // end date must be after the start date

/**
 * "Today" for date rules = the calendar date in the earliest time zone (UTC−12), so a date that is
 * still today anywhere on Earth is accepted; nothing that has ended everywhere is.
 */
export const planningToday = (now: Date = new Date()) =>
  new Date(now.getTime() - 12 * 3_600_000).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export type RuleIssue = { path: string; message: string };

/**
 * Trip date rules. `changed` limits the "not in the past" rule to fields the user is changing, so
 * a trip already under way can still be renamed.
 */
export function checkTripDates(
  v: { startDate: string; endDate: string },
  today: string,
  changed: { startDate?: boolean; endDate?: boolean } = { startDate: true, endDate: true },
): RuleIssue[] {
  const out: RuleIssue[] = [];
  if (changed.startDate && v.startDate < today)
    out.push({ path: 'startDate', message: 'Start date cannot be in the past' });
  if (changed.startDate && daysBetween(today, v.startDate) > MAX_PLANNING_HORIZON_DAYS)
    out.push({ path: 'startDate', message: 'Trips can be planned at most 2 years ahead' });
  if (changed.endDate && v.endDate < today)
    out.push({ path: 'endDate', message: 'End date cannot be in the past' });
  const nights = daysBetween(v.startDate, v.endDate);
  if (nights < MIN_TRIP_NIGHTS)
    out.push({ path: 'endDate', message: 'End date must be after the start date' });
  else if (nights > MAX_TRIP_DAYS)
    out.push({ path: 'endDate', message: `Trips can be at most ${MAX_TRIP_DAYS} days long` });
  return out;
}

/** `HH:MM` → minutes since midnight. */
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Two timed slots on the same day overlap (touching end/start is fine). */
export const timesOverlap = (
  a: { start: string; end: string },
  b: { start: string; end: string },
) => mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end);

export const durationMatches = (start: string, end: string, minutes: number) =>
  mins(end) - mins(start) === minutes;
