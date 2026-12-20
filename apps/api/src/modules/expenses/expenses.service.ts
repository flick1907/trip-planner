import {
  can,
  computeBalances,
  computeShares,
  suggestTransfers,
  type Balances,
  type CreateExpenseInput,
  type CreateSettlementInput,
  type Expense,
  type ExpenseCategory,
  type Settlement,
} from '@rendezvous/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import type { TripActor } from '../../lib/actor.js';
import { clock } from '../../lib/clock.js';
import { serializable, type Tx } from '../../lib/db.js';
import { isoDate } from '../../lib/dto.js';
import { AppError } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { auditService } from '../audit/audit.service.js';
import { assertTripWritable } from '../membership/membership.service.js';
import { expenseInclude, expensesRepository as repo } from './expenses.repository.js';

type ExpenseRow = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;
type SettlementRow = NonNullable<Awaited<ReturnType<typeof repo.findSettlement>>>;

const invalid = (path: string, message: string) =>
  new AppError('VALIDATION_ERROR', message, [{ path, message }]);
const forbid = () => new AppError('FORBIDDEN', 'You do not have permission to do that');

export const toExpenseDto = (e: ExpenseRow): Expense => ({
  id: e.id,
  title: e.title,
  amountMinor: Number(e.amountMinor),
  currency: e.currency,
  paidByMemberId: e.paidByMemberId,
  splitMode: e.splitMode,
  expenseDate: isoDate(e.expenseDate),
  category: e.category,
  notes: e.notes,
  status: e.status,
  shares: e.shares
    .map((s) => ({ memberId: s.memberId, shareMinor: Number(s.shareMinor), value: s.weight }))
    .sort((a, b) => (a.memberId < b.memberId ? -1 : 1)),
  createdByMemberId: e.createdByMemberId,
  createdAt: e.createdAt.toISOString(),
  version: e.version,
});

export const toSettlementDto = (s: SettlementRow): Settlement => ({
  id: s.id,
  fromMemberId: s.fromMemberId,
  toMemberId: s.toMemberId,
  amountMinor: Number(s.amountMinor),
  currency: s.currency,
  status: s.status,
  note: s.note,
  createdByMemberId: s.createdByMemberId,
  createdAt: s.createdAt.toISOString(),
  confirmedAt: s.confirmedAt?.toISOString() ?? null,
});

async function balancesIn(tripId: string, tx?: Tx) {
  const { expenses, settlements } = await repo.ledger(tripId, tx);
  const balances = computeBalances(
    expenses.map((e) => ({
      status: e.status,
      paidByMemberId: e.paidByMemberId,
      amountMinor: Number(e.amountMinor),
      shares: e.shares.map((s) => ({ memberId: s.memberId, shareMinor: Number(s.shareMinor) })),
    })),
    settlements.map((s) => ({
      status: s.status,
      fromMemberId: s.fromMemberId,
      toMemberId: s.toMemberId,
      amountMinor: Number(s.amountMinor),
    })),
  );
  return { balances, expenses };
}
const netOf = (b: { memberId: string; netMinor: number }[], id: string) =>
  b.find((x) => x.memberId === id)?.netMinor ?? 0;

export const expensesService = {
  async create(ctx: TripActor, input: CreateExpenseInput): Promise<Expense> {
    assertTripWritable(ctx);
    const tripId = ctx.member.tripId;
    // Payer and participants must belong to this trip (active or historical — EXPENSE doc §Split modes).
    const ids = new Set((await repo.members(tripId)).map((m) => m.id));
    if (!ids.has(input.paidByMemberId))
      throw invalid('paidByMemberId', 'Payer is not in this trip');
    input.participants.forEach((p, i) => {
      if (!ids.has(p.memberId))
        throw invalid(`participants.${i}.memberId`, 'Not a member of this trip');
    });
    // No future-dated spending (a day of slack for time zones).
    const tomorrow = new Date(clock.now().getTime() + 86_400_000).toISOString().slice(0, 10);
    if (input.expenseDate > tomorrow)
      throw invalid('expenseDate', 'Expense date cannot be in the future');

    const shares = computeShares(input.amountMinor, input.splitMode, input.participants);
    const valueOf = new Map(input.participants.map((p) => [p.memberId, p.value ?? null]));
    return serializable(async (tx) => {
      const row = await repo.createExpense(
        {
          id: uuidv7(),
          tripId,
          title: input.title,
          amountMinor: BigInt(input.amountMinor),
          currency: ctx.member.trip.currency,
          paidByMemberId: input.paidByMemberId,
          splitMode: input.splitMode,
          expenseDate: new Date(`${input.expenseDate}T00:00:00Z`),
          category: input.category ?? null,
          notes: input.notes ?? null,
          createdByMemberId: ctx.member.id,
          shares: {
            create: shares.map((s) => ({
              id: uuidv7(),
              memberId: s.memberId,
              shareMinor: BigInt(s.shareMinor),
              weight: input.splitMode === 'equal' ? null : (valueOf.get(s.memberId) ?? null),
            })),
          },
        },
        tx,
      );
      const dto = toExpenseDto(row);
      await auditService.record(tx, ctx, {
        tripId,
        action: 'expense.create',
        entityType: 'Expense',
        entityId: row.id,
        after: dto,
      });
      return dto;
    });
  },

  async list(ctx: TripActor, status?: 'active' | 'voided'): Promise<Expense[]> {
    return (await repo.listExpenses(ctx.member.tripId, status)).map(toExpenseDto);
  },

  async void(ctx: TripActor, id: string): Promise<Expense> {
    assertTripWritable(ctx);
    return serializable(async (tx) => {
      const e = await repo.findExpense(ctx.member.tripId, id, tx);
      if (!e) throw new AppError('NOT_FOUND', 'Expense not found');
      if (e.createdByMemberId !== ctx.member.id && !can(ctx.member.role, 'expense.manage'))
        throw forbid();
      if (e.status === 'voided') return toExpenseDto(e);
      const row = await repo.voidExpense(id, ctx.member.id, tx);
      const dto = toExpenseDto(row);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'expense.void',
        entityType: 'Expense',
        entityId: id,
        before: toExpenseDto(e),
        after: dto,
      });
      return dto;
    });
  },

  async balances(ctx: TripActor): Promise<Balances> {
    const { balances, expenses } = await balancesIn(ctx.member.tripId);
    const byCategory: Balances['totals']['byCategory'] = {
      accommodation: 0,
      transport: 0,
      activities: 0,
      food: 0,
      other: 0,
      uncategorised: 0,
    };
    let spent = 0;
    let myShare = 0;
    let myPaid = 0;
    for (const e of expenses) {
      const amt = Number(e.amountMinor);
      spent += amt;
      byCategory[(e.category ?? 'uncategorised') as ExpenseCategory | 'uncategorised'] += amt;
      if (e.paidByMemberId === ctx.member.id) myPaid += amt;
      myShare += Number(e.shares.find((s) => s.memberId === ctx.member.id)?.shareMinor ?? 0);
    }
    return {
      balances,
      suggestedTransfers: suggestTransfers(balances),
      totals: { spentMinor: spent, byCategory, myShareMinor: myShare, myPaidMinor: myPaid },
      currency: ctx.member.trip.currency,
      calculated: true,
    };
  },

  async settle(ctx: TripActor, input: CreateSettlementInput): Promise<Settlement> {
    assertTripWritable(ctx);
    if (input.fromMemberId !== ctx.member.id && !can(ctx.member.role, 'expense.manage'))
      throw forbid();
    const ids = new Set((await repo.members(ctx.member.tripId)).map((m) => m.id));
    if (!ids.has(input.fromMemberId) || !ids.has(input.toMemberId))
      throw invalid('toMemberId', 'Both people must be in this trip');
    return serializable(async (tx) => {
      const { balances } = await balancesIn(ctx.member.tripId, tx);
      assertNoOverpay(balances, input.fromMemberId, input.toMemberId, input.amountMinor);
      const row = await repo.createSettlement(
        {
          id: uuidv7(),
          tripId: ctx.member.tripId,
          fromMemberId: input.fromMemberId,
          toMemberId: input.toMemberId,
          amountMinor: BigInt(input.amountMinor),
          currency: ctx.member.trip.currency,
          createdByMemberId: ctx.member.id,
          note: input.note ?? null,
        },
        tx,
      );
      const dto = toSettlementDto(row);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: 'settlement.create',
        entityType: 'Settlement',
        entityId: row.id,
        after: dto,
      });
      return dto;
    });
  },

  /** Receiver (or an organiser) confirms; balances are re-checked inside the transaction to block overpaying. */
  async decide(ctx: TripActor, id: string, status: 'confirmed' | 'rejected'): Promise<Settlement> {
    assertTripWritable(ctx);
    return serializable(async (tx) => {
      const s = await repo.findSettlement(ctx.member.tripId, id, tx);
      if (!s) throw new AppError('NOT_FOUND', 'Settlement not found');
      if (s.toMemberId !== ctx.member.id && !can(ctx.member.role, 'expense.manage')) throw forbid();
      if (s.status !== 'pending')
        throw new AppError('CONFLICT', `This payment is already ${s.status}`);
      if (status === 'confirmed') {
        const { balances } = await balancesIn(ctx.member.tripId, tx);
        assertNoOverpay(balances, s.fromMemberId, s.toMemberId, Number(s.amountMinor));
      }
      const row = await repo.setSettlementStatus(id, status, tx);
      const dto = toSettlementDto(row);
      await auditService.record(tx, ctx, {
        tripId: ctx.member.tripId,
        action: `settlement.${status === 'confirmed' ? 'confirm' : 'reject'}`,
        entityType: 'Settlement',
        entityId: id,
        before: toSettlementDto(s),
        after: dto,
      });
      return dto;
    });
  },

  async settlements(ctx: TripActor): Promise<Settlement[]> {
    return (await repo.listSettlements(ctx.member.tripId)).map(toSettlementDto);
  },
};

/** EXPENSE doc §Settlement lifecycle: a payment may be partial but never more than is owed. */
function assertNoOverpay(
  balances: { memberId: string; netMinor: number }[],
  from: string,
  to: string,
  amountMinor: number,
) {
  const owes = Math.max(0, -netOf(balances, from));
  const owed = Math.max(0, netOf(balances, to));
  if (amountMinor > Math.min(owes, owed))
    throw new AppError('CONFLICT', 'That is more than is owed between you two', [
      { path: 'amountMinor', message: `At most ${Math.min(owes, owed)}` },
    ]);
}
