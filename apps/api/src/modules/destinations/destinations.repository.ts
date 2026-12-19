import type {
  DestinationCategory,
  DestinationStatus,
  Prisma,
} from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

const withPlace = { place: true } as const;

export const destinationsRepository = {
  findInTrip: (tripId: string, id: string, tx: Tx = db) =>
    tx.destination.findFirst({ where: { id, tripId, deletedAt: null }, include: withPlace }),
  list: (
    tripId: string,
    q: {
      status?: DestinationStatus;
      category?: DestinationCategory;
      cursor?: string;
      limit: number;
    },
  ) =>
    db.destination.findMany({
      where: {
        tripId,
        deletedAt: null,
        ...(q.status ? { status: q.status } : {}),
        ...(q.category ? { category: q.category } : {}),
        ...(q.cursor ? { id: { lt: q.cursor } } : {}),
      },
      include: withPlace,
      orderBy: { id: 'desc' }, // UUIDv7 ≈ creation order
      take: q.limit + 1,
    }),
  create: (data: Prisma.DestinationUncheckedCreateInput, tx: Tx) =>
    tx.destination.create({ data, include: withPlace }),
  /** Optimistic lock: only succeeds if `version` is unchanged. */
  updateIfVersion: async (
    tripId: string,
    id: string,
    version: number,
    data: Prisma.DestinationUncheckedUpdateManyInput,
    tx: Tx,
  ) =>
    (
      await tx.destination.updateMany({
        where: { id, tripId, version, deletedAt: null },
        data: { ...data, version: { increment: 1 } },
      })
    ).count === 1,
};
