import type { Trip, TripMember } from '../generated/prisma/client.js';

/** Who is acting; services receive this instead of `req` (SYSTEM_ARCHITECTURE §Request flow). */
export type Actor = { userId: string; requestId: string };
/** Caller's active membership (with its trip), resolved server-side by `tripContext`. */
export type ActiveMember = TripMember & { trip: Trip };
export type TripActor = Actor & { member: ActiveMember };
