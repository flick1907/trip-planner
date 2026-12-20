import { z } from 'zod';
import {
  computeShares,
  MAX_AMOUNT_MINOR,
  SplitError,
  type Balance,
  type Transfer,
} from './money.js';

// Phase 5 — EXPENSE_AND_SETTLEMENT_LOGIC.md / API_SPECIFICATION §Expenses & settlements.
export const expenseCategory = z.enum([
  'accommodation',
  'transport',
  'activities',
  'food',
  'other',
]);
export type ExpenseCategory = z.infer<typeof expenseCategory>;
export const splitMode = z.enum(['equal', 'exact', 'percent', 'shares']);
export const expenseStatus = z.enum(['active', 'voided']);
export const settlementStatus = z.enum(['pending', 'confirmed', 'rejected', 'cancelled']);

const amount = z.int().min(1).max(MAX_AMOUNT_MINOR);

export const createExpenseSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120),
    amountMinor: amount,
    paidByMemberId: z.uuid(),
    splitMode,
    expenseDate: z.iso.date(),
    participants: z
      .array(z.strictObject({ memberId: z.uuid(), value: z.int().min(0).optional() }))
      .min(1)
      .max(25),
    category: expenseCategory.optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .superRefine((v, ctx) => {
    // Same engine as the server's authoritative split, so the form shows the exact same errors.
    try {
      computeShares(v.amountMinor, v.splitMode, v.participants);
    } catch (e) {
      if (!(e instanceof SplitError)) throw e;
      ctx.addIssue({
        code: 'custom',
        path: e.path.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)),
        message: e.message,
      });
    }
  });
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const listExpensesQuerySchema = z.strictObject({ status: expenseStatus.optional() });

export const createSettlementSchema = z
  .strictObject({
    fromMemberId: z.uuid(),
    toMemberId: z.uuid(),
    amountMinor: amount,
    note: z.string().trim().max(500).optional(),
  })
  .refine((s) => s.fromMemberId !== s.toMemberId, {
    path: ['toMemberId'],
    message: 'Choose someone else',
  });
export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;

export interface Expense {
  id: string;
  title: string;
  amountMinor: number;
  currency: string;
  paidByMemberId: string;
  splitMode: z.infer<typeof splitMode>;
  expenseDate: string;
  category: ExpenseCategory | null;
  notes: string | null;
  status: z.infer<typeof expenseStatus>;
  shares: { memberId: string; shareMinor: number; value: number | null }[];
  createdByMemberId: string;
  createdAt: string;
  version: number;
}

export interface Settlement {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  currency: string;
  status: z.infer<typeof settlementStatus>;
  note: string | null;
  createdByMemberId: string;
  createdAt: string;
  confirmedAt: string | null;
}

export interface Balances {
  balances: Balance[];
  suggestedTransfers: Transfer[];
  totals: {
    spentMinor: number;
    byCategory: Record<ExpenseCategory | 'uncategorised', number>;
    /** Caller's share of active expenses, and what the caller paid. */
    myShareMinor: number;
    myPaidMinor: number;
  };
  currency: string;
  calculated: true;
}
