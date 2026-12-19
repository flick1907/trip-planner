import type { PollStatus } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

export const pollInclude = {
  options: { orderBy: { position: 'asc' } },
  votes: { select: { optionId: true, userId: true } },
  decision: true,
} as const;

export const pollsRepository = {
  list: (tripId: string, status?: PollStatus) =>
    db.poll.findMany({
      where: { tripId, ...(status ? { status } : {}) },
      include: pollInclude,
      orderBy: { id: 'desc' },
    }),
  find: (tripId: string, id: string, tx: Tx = db) =>
    tx.poll.findFirst({ where: { id, tripId }, include: pollInclude }),
  /** userId → membership id for everyone who ever belonged (voters may have left). */
  memberIds: async (tripId: string) =>
    new Map(
      (await db.tripMember.findMany({ where: { tripId }, select: { id: true, userId: true } })).map(
        (m) => [m.userId, m.id],
      ),
    ),
  liveDestinations: (tripId: string, ids: string[], tx: Tx) =>
    tx.destination.findMany({
      where: { tripId, id: { in: ids }, deletedAt: null },
      select: { id: true, status: true },
    }),
};
