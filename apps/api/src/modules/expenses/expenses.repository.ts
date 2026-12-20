import type { Prisma } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

export const expenseInclude = { shares: true } as const satisfies Prisma.ExpenseInclude;

export const expensesRepository = {
  members: (tripId: string, tx: Tx = db) =>
    tx.tripMember.findMany({ where: { tripId }, select: { id: true, userId: true, status: true } }),

  createExpense: (data: Prisma.ExpenseUncheckedCreateInput, tx: Tx) =>
    tx.expense.create({ data, include: expenseInclude }),

  listExpenses: (tripId: string, status?: 'active' | 'voided') =>
    db.expense.findMany({
      where: { tripId, ...(status ? { status } : {}) },
      include: expenseInclude,
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      take: 500, // shortcut: no cursor yet; a trip rarely has > 500 expenses — add cursor paging when one does
    }),

  findExpense: (tripId: string, id: string, tx: Tx = db) =>
    tx.expense.findFirst({ where: { id, tripId }, include: expenseInclude }),

  voidExpense: (id: string, by: string, tx: Tx) =>
    tx.expense.update({
      where: { id },
      data: { status: 'voided', voidedAt: new Date(), voidedBy: by, version: { increment: 1 } },
      include: expenseInclude,
    }),

  /** Everything the balance engine needs (active expenses with shares, settlements). */
  ledger: async (tripId: string, tx: Tx = db) => {
    const [expenses, settlements] = await Promise.all([
      tx.expense.findMany({ where: { tripId, status: 'active' }, include: expenseInclude }),
      tx.settlement.findMany({ where: { tripId } }),
    ]);
    return { expenses, settlements };
  },

  createSettlement: (data: Prisma.SettlementUncheckedCreateInput, tx: Tx) =>
    tx.settlement.create({ data }),
  findSettlement: (tripId: string, id: string, tx: Tx = db) =>
    tx.settlement.findFirst({ where: { id, tripId } }),
  setSettlementStatus: (id: string, status: 'confirmed' | 'rejected', tx: Tx) =>
    tx.settlement.update({
      where: { id },
      data: { status, ...(status === 'confirmed' ? { confirmedAt: new Date() } : {}) },
    }),
  listSettlements: (tripId: string) =>
    db.settlement.findMany({ where: { tripId }, orderBy: { createdAt: 'desc' }, take: 500 }),
};
