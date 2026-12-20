import { z } from 'zod';
import { latitude, longitude } from './places.js';

// Phase 5 slice (API_SPECIFICATION §Budget: PUT /budget/estimates/me) + D-031 origin & route plan.
export const myPlanSchema = z.strictObject({
  /** My total budget for this trip, trip currency, minor units. */
  maxTotalMinor: z.int().min(0).max(1_000_000_000_000),
  note: z.string().trim().max(500).optional(),
  /** Where I travel from (e.g. home city). */
  origin: z
    .strictObject({ name: z.string().trim().min(1).max(200), latitude, longitude })
    .nullable()
    .optional(),
});
export type MyPlanInput = z.infer<typeof myPlanSchema>;

export interface MyPlan {
  maxTotalMinor: number;
  note: string | null;
  origin: { name: string; latitude: number; longitude: number } | null;
  updatedAt: string;
}

export interface RouteStop {
  id: string; // destination id, or 'origin'
  name: string;
  latitude: number;
  longitude: number;
}
export interface RouteLeg {
  from: string;
  to: string;
  distanceKm: number;
  driveHours: number;
}
export interface RouteOrder {
  stops: RouteStop[];
  legs: RouteLeg[];
  totalKm: number;
  totalDriveHours: number;
}

export interface RoutePlan {
  /** Stops as the group added them (origin first, back to origin if set). */
  asAdded: RouteOrder | null;
  /** Shortest-drive visiting order; null when already optimal or < 2 stops. */
  optimized: (RouteOrder & { savesHours: number; savesKm: number }) | null;
  /** Home → first stop and last stop → home, for the chosen order (null without an origin). */
  getThere: { legs: RouteLeg[]; totalKm: number; totalDriveHours: number } | null;
  pace: {
    days: number;
    stops: number;
    driveHoursPerDay: number;
    level: 'relaxed' | 'balanced' | 'hectic';
    longLegs: RouteLeg[]; // single drives over 7 h
    nightsPerStop: number;
  } | null;
  budget: {
    totalMinor: number;
    perDayMinor: number;
    /** Live train/flight fares need a provider key; until then this is null (never guessed). */
    transport: null;
    faresConnected: false;
  } | null;
  origin: MyPlan['origin'];
  source: 'osrm' | 'straight_line';
  provenance: 'calculated';
}
