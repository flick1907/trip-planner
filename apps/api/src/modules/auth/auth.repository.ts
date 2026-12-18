import { db, type Tx } from '../../lib/db.js';

type NewSession = {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  userAgent: string | null;
  ip: string | null;
};

export const authRepository = {
  createSession: (data: NewSession, tx: Tx = db) => tx.session.create({ data }),
  findSessionByHash: (tokenHash: string) => db.session.findUnique({ where: { tokenHash } }),
  /** Atomic: true only for the single caller that flips an active session to revoked. */
  revokeIfActive: async (id: string) =>
    (
      await db.session.updateMany({
        where: { id, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    ).count === 1,
  revokeFamily: (familyId: string) =>
    db.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
};
