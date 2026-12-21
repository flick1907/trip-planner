import { z } from 'zod';

// REALTIME_COLLABORATION.md + D-035: sockets only say "something changed"; REST stays the write path.
export const SOCKET_PATH = '/api/socket.io';

export const LIVE_AREAS = [
  'trip',
  'members',
  'destinations',
  'itinerary',
  'polls',
  'money',
  'budget',
] as const;
export type LiveArea = (typeof LIVE_AREAS)[number];

/** Which trip tab a member has open (URL segment), shown as "Priya · on Map". */
const view = z
  .string()
  .max(24)
  .regex(/^[a-z-]*$/);
export const tripJoinSchema = z.strictObject({ tripId: z.uuid(), view: view.optional() });
export const presenceViewSchema = z.strictObject({ view });

export interface TripChangedEvent {
  id: string;
  type: 'trip.changed';
  tripId: string;
  area: LiveArea;
  /** null when naming the actor would leak something REST hides (e.g. a vote). */
  actorMemberId: string | null;
  occurredAt: string;
}

export interface PresenceEntry {
  memberId: string;
  view: string | null;
}
export interface PresenceEvent {
  tripId: string;
  members: PresenceEntry[];
}
