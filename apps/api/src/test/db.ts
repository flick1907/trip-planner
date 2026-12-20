import { db } from '../lib/db.js';

export const hasDb = !process.env.SKIP_DB_TESTS;

export async function resetDb() {
  if (process.env.NODE_ENV !== 'test') throw new Error('resetDb outside tests');
  // Never wipe a real database: the test DB's name must say so (.env.test → …/rendezvous_test).
  if (!/test/i.test(new URL(process.env.DATABASE_URL!).pathname))
    throw new Error('resetDb refused: DATABASE_URL is not a test database');
  await db.$executeRaw`TRUNCATE settlements, expense_shares, expenses, assistant_messages, member_budget_estimates, decisions, votes, poll_options, polls, itinerary_items, itinerary_days, destinations, places, audit_events, trip_invitations, trip_members, trips, sessions, users CASCADE`;
}
