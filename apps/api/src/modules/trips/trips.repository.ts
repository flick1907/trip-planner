import type { Prisma, TripStatus } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

export const tripsRepository = {
  /** Live itinerary items / dated destinations falling outside [start, end]. */
  countOutsideRange: async (tripId: string, start: Date, end: Date) => {
    const [items, destinations] = await Promise.all([
      db.itineraryItem.count({
        where: {
          tripId,
          deletedAt: null,
          day: { OR: [{ date: { lt: start } }, { date: { gt: end } }] },
        },
      }),
      db.destination.count({
        where: {
          tripId,
          deletedAt: null,
          OR: [{ startDate: { lt: start } }, { endDate: { gt: end } }],
        },
      }),
    ]);
    return { items, destinations };
  },
  create: (data: Prisma.TripUncheckedCreateInput, tx: Tx) => tx.trip.create({ data }),
  update: (id: string, data: Prisma.TripUpdateInput, tx: Tx = db) =>
    tx.trip.update({ where: { id }, data }),
  /** Caller's active memberships with trip + active member count. */
  listForUser: (userId: string, status?: TripStatus) =>
    db.tripMember.findMany({
      where: { userId, status: 'active', ...(status ? { trip: { status } } : {}) },
      include: {
        trip: { include: { _count: { select: { members: { where: { status: 'active' } } } } } },
      },
      orderBy: { trip: { startDate: 'asc' } },
    }),
};
