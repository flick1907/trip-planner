import type { Prisma } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

export const itemInclude = {
  day: true,
  place: true,
  destination: { include: { place: true } },
} as const;
const live = { deletedAt: null } as const;

export const itineraryRepository = {
  days: (tripId: string) => db.itineraryDay.findMany({ where: { tripId } }),
  items: (tripId: string) =>
    db.itineraryItem.findMany({
      where: { tripId, ...live },
      include: itemInclude,
      orderBy: { position: 'asc' },
    }),
  findItem: (tripId: string, id: string, tx: Tx = db) =>
    tx.itineraryItem.findFirst({ where: { id, tripId, ...live }, include: itemInclude }),
  /** Day rows are created lazily, on the first item placed on that date. */
  upsertDay: (data: { id: string; tripId: string; date: Date; dayNumber: number }, tx: Tx) =>
    tx.itineraryDay.upsert({
      where: { tripId_date: { tripId: data.tripId, date: data.date } },
      create: data,
      update: {},
    }),
  /** Live positions in a day, ascending. */
  positions: (dayId: string, tx: Tx) =>
    tx.itineraryItem.findMany({
      where: { dayId, ...live },
      select: { id: true, position: true },
      orderBy: { position: 'asc' },
    }),
  timed: (dayId: string, tx: Tx) =>
    tx.itineraryItem.findMany({
      where: { dayId, ...live, startTime: { not: null }, endTime: { not: null } },
      select: { id: true, title: true, startTime: true, endTime: true },
    }),
  create: (data: Prisma.ItineraryItemUncheckedCreateInput, tx: Tx) =>
    tx.itineraryItem.create({ data, include: itemInclude }),
  updateIfVersion: async (
    tripId: string,
    id: string,
    version: number,
    data: Prisma.ItineraryItemUncheckedUpdateManyInput,
    tx: Tx,
  ) =>
    (
      await tx.itineraryItem.updateMany({
        where: { id, tripId, version, ...live },
        data: { ...data, version: { increment: 1 } },
      })
    ).count === 1,
  destinationInTrip: (tripId: string, id: string, tx: Tx) =>
    tx.destination.findFirst({ where: { id, tripId, deletedAt: null }, select: { id: true } }),
  placeExists: (id: string, tx: Tx) => tx.place.findUnique({ where: { id }, select: { id: true } }),
};
