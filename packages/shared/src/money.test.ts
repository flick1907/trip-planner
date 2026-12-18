import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  parseMoneyInput,
  MAX_AMOUNT_MINOR,
  SplitError,
  computeBalances,
  computeShares,
  suggestTransfers,
  type LedgerExpense,
  type Participant,
} from './money.js';

const sum = (xs: { shareMinor: number }[]) => xs.reduce((a, s) => a + s.shareMinor, 0);
const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ memberId: `m${i}` }));

describe('computeShares — documented edge cases', () => {
  it('1 minor unit over 3 → first by memberId gets it', () => {
    expect(computeShares(1, 'equal', ids(3))).toEqual([
      { memberId: 'm0', shareMinor: 1 },
      { memberId: 'm1', shareMinor: 0 },
      { memberId: 'm2', shareMinor: 0 },
    ]);
  });
  it('API spec example: 300001 over 3', () => {
    expect(computeShares(300001, 'equal', ids(3)).map((s) => s.shareMinor)).toEqual([
      100001, 100000, 100000,
    ]);
  });
  it('0-decimal currency behaves the same (units are just integers)', () => {
    expect(computeShares(1000, 'equal', ids(3)).map((s) => s.shareMinor)).toEqual([334, 333, 333]);
  });
  it('single participant takes all', () => {
    expect(computeShares(999, 'equal', ids(1))).toEqual([{ memberId: 'm0', shareMinor: 999 }]);
  });
  it('percent 33.33/33.33/33.34 of 100.00', () => {
    const ps = [
      { memberId: 'a', value: 3333 },
      { memberId: 'b', value: 3333 },
      { memberId: 'c', value: 3334 },
    ];
    expect(computeShares(10000, 'percent', ps).map((s) => s.shareMinor)).toEqual([
      3333, 3333, 3334,
    ]);
  });
  it('percent leftover goes to the largest remainder', () => {
    // 100 × 1/3 each → 33.33 → remainders equal → ties by memberId
    const ps = [3334, 3333, 3333].map((value, i) => ({ memberId: `m${i}`, value }));
    expect(computeShares(100, 'percent', ps).map((s) => s.shareMinor)).toEqual([34, 33, 33]);
  });
  it('weights with large ratios', () => {
    const ps = [
      { memberId: 'a', value: 1_000_000 },
      { memberId: 'b', value: 1 },
    ];
    expect(computeShares(1000, 'shares', ps)).toEqual([
      { memberId: 'a', shareMinor: 1000 },
      { memberId: 'b', shareMinor: 0 },
    ]);
  });
  it('max amount with percent does not overflow', () => {
    const s = computeShares(MAX_AMOUNT_MINOR, 'percent', [
      { memberId: 'a', value: 1 },
      { memberId: 'b', value: 9999 },
    ]);
    expect(sum(s)).toBe(MAX_AMOUNT_MINOR);
  });
  it.each([
    ['zero amount', () => computeShares(0, 'equal', ids(2))],
    ['fractional amount', () => computeShares(10.5, 'equal', ids(2))],
    ['too large', () => computeShares(MAX_AMOUNT_MINOR + 1, 'equal', ids(2))],
    ['no participants', () => computeShares(10, 'equal', [])],
    [
      'duplicate participant',
      () => computeShares(10, 'equal', [{ memberId: 'a' }, { memberId: 'a' }]),
    ],
    [
      'exact sum mismatch',
      () =>
        computeShares(10, 'exact', [
          { memberId: 'a', value: 4 },
          { memberId: 'b', value: 5 },
        ]),
    ],
    ['percent not 100', () => computeShares(10, 'percent', [{ memberId: 'a', value: 5000 }])],
    ['all-zero weights', () => computeShares(10, 'shares', [{ memberId: 'a', value: 0 }])],
    ['missing value', () => computeShares(10, 'exact', [{ memberId: 'a' }])],
  ])('rejects %s', (_, f) => expect(f).toThrow(SplitError));
});

// ── Property tests (TESTING_STRATEGY §Expenses) ──
const amountArb = fc.integer({ min: 1, max: MAX_AMOUNT_MINOR });
const memberIdsArb = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), {
  minLength: 1,
  maxLength: 12,
});
const splitArb = fc.oneof(
  fc
    .tuple(amountArb, memberIdsArb)
    .map(([a, m]) => [a, 'equal' as const, m.map((memberId) => ({ memberId }))] as const),
  fc
    .tuple(
      amountArb,
      memberIdsArb,
      fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 12, maxLength: 12 }),
    )
    .filter(([, m, w]) => w.slice(0, m.length).some((x) => x > 0))
    .map(
      ([a, m, w]) =>
        [a, 'shares' as const, m.map((memberId, i) => ({ memberId, value: w[i]! }))] as const,
    ),
);
const shuffle = <T>(xs: readonly T[], seed: number) =>
  [...xs]
    .map((x, i) => ({ x, k: (i * 7919 + seed) % 104729 }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.x);

describe('computeShares — properties', () => {
  it('shares sum exactly to the amount and are non-negative', () =>
    fc.assert(
      fc.property(splitArb, ([amount, mode, ps]) => {
        const s = computeShares(amount, mode, ps as Participant[]);
        return (
          sum(s) === amount &&
          s.every((x) => x.shareMinor >= 0 && Number.isSafeInteger(x.shareMinor))
        );
      }),
    ));
  it('is deterministic and invariant to participant order', () =>
    fc.assert(
      fc.property(splitArb, fc.nat(), ([amount, mode, ps], seed) => {
        const a = computeShares(amount, mode, ps as Participant[]);
        const b = computeShares(amount, mode, shuffle(ps, seed) as Participant[]);
        expect(b).toEqual(a);
      }),
    ));
  it('equal split: shares differ by at most 1', () =>
    fc.assert(
      fc.property(amountArb, memberIdsArb, (amount, m) => {
        const v = computeShares(
          amount,
          'equal',
          m.map((memberId) => ({ memberId })),
        ).map((s) => s.shareMinor);
        return Math.max(...v) - Math.min(...v) <= 1;
      }),
    ));
});

describe('balances and transfers', () => {
  const expense = (
    paidBy: string,
    amount: number,
    members: string[],
    status: 'active' | 'voided' = 'active',
  ): LedgerExpense => ({
    paidByMemberId: paidBy,
    amountMinor: amount,
    status,
    shares: computeShares(
      amount,
      'equal',
      members.map((memberId) => ({ memberId })),
    ),
  });

  it('payer not a participant; voided and pending excluded', () => {
    const b = computeBalances(
      [expense('a', 900, ['b', 'c']), expense('b', 500, ['a', 'b'], 'voided')],
      [
        { fromMemberId: 'b', toMemberId: 'a', amountMinor: 450, status: 'confirmed' },
        { fromMemberId: 'c', toMemberId: 'a', amountMinor: 450, status: 'pending' },
      ],
    );
    expect(b).toEqual([
      { memberId: 'a', netMinor: 450 },
      { memberId: 'b', netMinor: 0 },
      { memberId: 'c', netMinor: -450 },
    ]);
    expect(suggestTransfers(b)).toEqual([{ fromMemberId: 'c', toMemberId: 'a', amountMinor: 450 }]);
  });

  it('net always sums to zero; transfers clear every balance in ≤ n−1 steps', () => {
    const exp = fc.record({
      payer: fc.integer({ min: 0, max: 5 }),
      amount: fc.integer({ min: 1, max: 1_000_000 }),
      members: fc.uniqueArray(fc.integer({ min: 0, max: 5 }), { minLength: 1, maxLength: 6 }),
      voided: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(exp, { maxLength: 30 }), (es) => {
        const balances = computeBalances(
          es.map((e) =>
            expense(
              `m${e.payer}`,
              e.amount,
              e.members.map((m) => `m${m}`),
              e.voided ? 'voided' : 'active',
            ),
          ),
          [],
        );
        expect(balances.reduce((a, b) => a + b.netMinor, 0)).toBe(0);
        const transfers = suggestTransfers(balances);
        const nonZero = balances.filter((b) => b.netMinor !== 0).length;
        expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
        const after = computeBalances(
          [],
          transfers.map((t) => ({ ...t, status: 'confirmed' as const })),
        ).map((b) => ({
          ...b,
          netMinor: b.netMinor + (balances.find((x) => x.memberId === b.memberId)?.netMinor ?? 0),
        }));
        expect(after.every((b) => b.netMinor === 0)).toBe(true);
      }),
    );
  });
});

describe('parseMoneyInput', () => {
  it.each([
    ['12.5', 'EUR', 1250],
    ['12', 'EUR', 1200],
    ['1,234.56', 'USD', 123456],
    ['0.07', 'EUR', 7],
    ['500', 'JPY', 500],
    ['1.234', 'KWD', 1234],
  ])('%s %s → %d', (input, cur, out) => expect(parseMoneyInput(input, cur)).toBe(out));
  it.each([
    ['1.234', 'EUR'],
    ['5.5', 'JPY'],
    ['-1', 'EUR'],
    ['abc', 'EUR'],
    ['', 'EUR'],
    ['1e3', 'EUR'],
  ])('rejects %s %s', (input, cur) => expect(parseMoneyInput(input, cur)).toBeNull());
});
