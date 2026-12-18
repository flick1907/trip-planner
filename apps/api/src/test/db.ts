import { db } from '../lib/db.js';

export const hasDb = !process.env.SKIP_DB_TESTS;

export async function resetDb() {
  if (process.env.NODE_ENV !== 'test') throw new Error('resetDb outside tests');
  await db.$executeRaw`TRUNCATE destinations, places, audit_events, trip_invitations, trip_members, trips, sessions, users CASCADE`;
}
