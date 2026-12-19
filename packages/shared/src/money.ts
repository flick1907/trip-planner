/**
 * EXPENSE_AND_SETTLEMENT_LOGIC.md — pure money engine shared by UI preview and server.
 * Amounts are integer minor units (safe integers in/out; BigInt internally so amount × 10000 never overflows).
 */
export const MAX_AMOUNT_MINOR = 1_000_000_000_000; // 10^12

export type SplitMode = 'equal' | 'exact' | 'percent' | 'shares';
export type Participant = { memberId: string; value?: number };
export type Share = { memberId: string; shareMinor: number };

export class SplitError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

const byId = (a: { memberId: string }, b: { memberId: string }) =>
  a.memberId < b.memberId ? -1 : a.memberId > b.memberId ? 1 : 0;

function requireInt(v: number | undefined, path: string, min: number): bigint {
  if (v === undefined || !Number.isSafeInteger(v) || v < min)
    throw new SplitError(path, `Must be an integer ≥ ${min}`);
  return BigInt(v);
}

/** Largest-remainder apportionment of `amount` by integer `weights`; ties by memberId (already sorted). */
function apportion(amount: bigint, ps: Participant[], weights: bigint[]): Share[] {
  const total = weights.reduce((a, b) => a + b, 0n);
  const raw = weights.map((w) => amount * w);
  const base = raw.map((r) => r / total);
  let left = amount - base.reduce((a, b) => a + b, 0n);
  const order = raw
    .map((r, i) => ({ i, rem: r % total }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  for (const { i } of order) {
    if (left === 0n) break;
    base[i]! += 1n;
    left -= 1n;
  }
  return ps.map((p, i) => ({ memberId: p.memberId, shareMinor: Number(base[i]) }));
}

/** Shares always sum exactly to `amountMinor`; output ordered by memberId. */
export function computeShares(
  amountMinor: number,
  mode: SplitMode,
  participants: Participant[],
): Share[] {
  const amount = requireInt(amountMinor, 'amountMinor', 1);
  if (amount > BigInt(MAX_AMOUNT_MINOR)) throw new SplitError('amountMinor', 'Amount is too large');
  if (participants.length === 0)
    throw new SplitError('participants', 'At least one participant is required');
  if (new Set(participants.map((p) => p.memberId)).size !== participants.length)
    throw new SplitError('participants', 'Participants must be unique');
  const ps = [...participants].sort(byId);
  const at = (i: number) => `participants.${participants.indexOf(ps[i]!)}.value`;

  switch (mode) {
    case 'equal':
      return apportion(
        amount,
        ps,
        ps.map(() => 1n),
      );
    case 'exact': {
      const vals = ps.map((p, i) => requireInt(p.value, at(i), 0));
      if (vals.reduce((a, b) => a + b, 0n) !== amount)
        throw new SplitError('participants', 'Exact amounts must add up to the total');
      return ps.map((p, i) => ({ memberId: p.memberId, shareMinor: Number(vals[i]) }));
    }
    case 'percent': {
      const bps = ps.map((p, i) => requireInt(p.value, at(i), 0));
      if (bps.reduce((a, b) => a + b, 0n) !== 10_000n)
        throw new SplitError('participants', 'Percentages must add up to 100%');
      return apportion(amount, ps, bps);
    }
    case 'shares': {
      const ws = ps.map((p, i) => requireInt(p.value, at(i), 0));
      if (ws.every((w) => w === 0n))
        throw new SplitError('participants', 'At least one share must be above zero');
      return apportion(amount, ps, ws);
    }
  }
}

export type LedgerExpense = {
  paidByMemberId: string;
  amountMinor: number;
  status: 'active' | 'voided';
  shares: Share[];
};
export type LedgerSettlement = {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
};
export type Balance = { memberId: string; netMinor: number };

/** Positive = is owed, negative = owes. Only active expenses and confirmed settlements count. */
export function computeBalances(
  expenses: LedgerExpense[],
  settlements: LedgerSettlement[],
): Balance[] {
  const net = new Map<string, bigint>();
  const add = (id: string, v: bigint) => net.set(id, (net.get(id) ?? 0n) + v);
  for (const e of expenses) {
    if (e.status !== 'active') continue;
    add(e.paidByMemberId, BigInt(e.amountMinor));
    for (const s of e.shares) add(s.memberId, -BigInt(s.shareMinor));
  }
  for (const s of settlements) {
    if (s.status !== 'confirmed') continue;
    add(s.fromMemberId, BigInt(s.amountMinor));
    add(s.toMemberId, -BigInt(s.amountMinor));
  }
  let sum = 0n;
  for (const v of net.values()) sum += v;
  if (sum !== 0n) throw new Error(`Invariant violated: balances sum to ${sum}`);
  return [...net].map(([memberId, v]) => ({ memberId, netMinor: Number(v) })).sort(byId);
}

export type Transfer = { fromMemberId: string; toMemberId: string; amountMinor: number };

/** Greedy: largest debtor pays largest creditor; ≤ n−1 transfers; ties by memberId. */
export function suggestTransfers(balances: Balance[]): Transfer[] {
  const desc = (a: { memberId: string; amt: number }, b: { memberId: string; amt: number }) =>
    b.amt - a.amt || byId(a, b);
  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ memberId: b.memberId, amt: b.netMinor }));
  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ memberId: b.memberId, amt: -b.netMinor }));
  const out: Transfer[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort(desc);
    debtors.sort(desc);
    const c = creditors[0]!;
    const d = debtors[0]!;
    const x = Math.min(c.amt, d.amt);
    out.push({ fromMemberId: d.memberId, toMemberId: c.memberId, amountMinor: x });
    c.amt -= x;
    d.amt -= x;
    if (c.amt === 0) creditors.shift();
    if (d.amt === 0) debtors.shift();
  }
  return out;
}

/** Currency minor-unit exponent (USD 2, JPY 0, KWD 3) from the platform's ISO 4217 data. */
export const currencyExponent = (currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;

/** "12.5" → 1250 for EUR — string parsing, never parseFloat × 100. Returns null if invalid. */
export function parseMoneyInput(input: string, currency: string): number | null {
  const exp = currencyExponent(currency);
  const m = input
    .trim()
    .replace(/[,\s]/g, '')
    .match(/^(\d+)(?:\.(\d*))?$/);
  if (!m || (m[2]?.length ?? 0) > exp) return null;
  const minor = Number(m[1]! + (m[2] ?? '').padEnd(exp, '0'));
  return Number.isSafeInteger(minor) && minor <= MAX_AMOUNT_MINOR ? minor : null;
}

export function formatMinor(minor: number, currency: string, locale?: string) {
  const exp = currencyExponent(currency);
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 10 ** exp);
}
