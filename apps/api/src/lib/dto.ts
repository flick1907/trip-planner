import type { Membership, Trip } from '@rendezvous/shared';
import type { Trip as TripRow, TripMember } from '../generated/prisma/client.js';

// Pure row → API mappers shared by trips and membership (keeps modules free of import cycles).
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const fromIsoDate = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (d: Date | null) => d?.toISOString() ?? null;

export const toTripDto = (t: TripRow): Trip => ({
  id: t.id,
  name: t.name,
  description: t.description,
  startDate: isoDate(t.startDate),
  endDate: isoDate(t.endDate),
  currency: t.currency,
  status: t.status,
  itineraryEditPolicy: t.itineraryEditPolicy,
  archivedAt: iso(t.archivedAt),
  createdAt: t.createdAt.toISOString(),
});

export const toMembershipDto = (m: TripMember): Membership => ({
  id: m.id,
  userId: m.userId,
  role: m.role,
  status: m.status,
  joinedAt: m.joinedAt.toISOString(),
  leftAt: iso(m.leftAt),
});
