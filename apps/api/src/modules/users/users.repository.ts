import { db, type Tx } from '../../lib/db.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const usersRepository = {
  findActiveById: (id: string) => db.user.findFirst({ where: { id, deletedAt: null } }),
  findActiveByEmail: (email: string) => db.user.findFirst({ where: { email, deletedAt: null } }),
  create: (data: Prisma.UserCreateInput, tx: Tx = db) => tx.user.create({ data }),
  update: (id: string, data: Prisma.UserUpdateInput) => db.user.update({ where: { id }, data }),
};
