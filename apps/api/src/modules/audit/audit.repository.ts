import type { Prisma } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

export const auditRepository = {
  insert: (data: Prisma.AuditEventUncheckedCreateInput, tx: Tx = db) =>
    tx.auditEvent.create({ data }),
};
