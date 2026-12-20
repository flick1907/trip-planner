import type { ItineraryItem } from './itinerary.js';
import type { Destination } from './places.js';
import type { Trip } from './trips.js';

// API_SPECIFICATION §Final itinerary, PRODUCT_SPEC §H, D-033
export type FinalWarning =
  | { kind: 'proposed_item'; itemId: string; date: string; title: string }
  | { kind: 'no_time'; itemId: string; date: string; title: string }
  | { kind: 'no_stay'; date: string }
  | { kind: 'undated_stay'; destinationId: string; title: string };

export interface FinalDay {
  date: string;
  dayNumber: number;
  notes: string | null;
  /** planned items only, in itinerary order */
  items: ItineraryItem[];
  /** confirmed accommodation covering the night of this date */
  accommodation: Destination[];
  /** route legs: empty until Phase 6b routing */
  legs: never[];
}

export interface FinalDecision {
  pollId: string;
  title: string;
  choice: string;
  rationale: string | null;
  decidedAt: string;
  provenance: 'confirmed';
}

export interface FinalItinerary {
  trip: Trip;
  days: FinalDay[];
  accommodation: Destination[];
  decisions: FinalDecision[];
  totals: { estimatedMinor: number; currency: string; provenance: 'calculated' };
  warnings: FinalWarning[];
  generatedAt: string;
}
