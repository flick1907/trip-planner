import { db } from '../../lib/db.js';

export const planRepository = {
  mine: (memberId: string) => db.memberBudgetEstimate.findUnique({ where: { memberId } }),

  upsert: (
    id: string,
    tripId: string,
    memberId: string,
    data: {
      maxTotalMinor: bigint;
      note: string | null;
      originName?: string | null;
      originLat?: number | null;
      originLng?: number | null;
    },
  ) =>
    db.memberBudgetEstimate.upsert({
      where: { memberId },
      create: { id, tripId, memberId, ...data },
      update: data,
    }),

  /** Places the group is considering, in the order they were added (food/transport stops aren't route stops). */
  routeStops: (tripId: string) =>
    db.destination.findMany({
      where: { tripId, status: { not: 'rejected' }, category: { notIn: ['food', 'transport'] } },
      orderBy: { createdAt: 'asc' },
      take: 9,
      select: { id: true, title: true, place: { select: { latitude: true, longitude: true } } },
    }),
};
