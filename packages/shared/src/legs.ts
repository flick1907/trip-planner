import { z } from 'zod';

// API_SPECIFICATION §Itinerary legs, MAPS_AND_EXTERNAL_INTEGRATIONS §Routing, D-034
export const itineraryLegsQuerySchema = z.strictObject({ date: z.iso.date().optional() });

/** A day is planned against this waking window (08:00–22:00). */
export const DAY_WINDOW_MIN = 14 * 60;
/** Above this much activity + travel a day is "tight". */
export const COMFORT_DAY_MIN = 10 * 60;

export interface Leg {
  fromItemId: string;
  toItemId: string;
  /** null when the router is unavailable or found no route: never invented. */
  distanceM: number | null;
  durationS: number | null;
  mode: 'driving';
  status: 'ok' | 'no_route' | 'unavailable';
  source: 'external_api' | null;
}

export interface LegConflict {
  fromItemId: string;
  toItemId: string;
  /** minutes the traveller would arrive after the next stop starts */
  lateByMin: number;
}

export interface DayFeasibility {
  level: 'ok' | 'tight' | 'overloaded' | 'unknown';
  activityMin: number;
  travelMin: number | null;
  /** items with neither an end time nor a duration */
  untimedItems: number;
  conflicts: LegConflict[];
  provenance: 'calculated';
}

export interface DayRoute {
  date: string;
  dayNumber: number;
  /** ordered item ids that have a place (stops on the map) */
  stopIds: string[];
  legs: Leg[];
  /** road line for the whole day as [lng, lat] pairs; null when unrouted */
  geometry: [number, number][] | null;
  totals: { distanceM: number; durationS: number } | null;
  feasibility: DayFeasibility;
}

export interface ItineraryLegs {
  days: DayRoute[];
  provider: 'osrm' | null;
  /** Live traffic is not connected: durations are typical road times. */
  liveTraffic: false;
}
