import {
  can,
  formatMinor,
  type Balances,
  type Expense,
  type ExpenseCategory,
  type Settlement,
  type TripWithMembership,
} from '@rendezvous/shared';
import { ArrowRight, Ban, Check, Plus, Receipt, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';
import { ease, NumberTicker } from '@/components/motion';
import { ErrorState, Loading } from '@/components/ui/states';
import { AddExpenseSheet, CATEGORY_META, initial } from '@/features/expenses/AddExpenseSheet';
import {
  useBalances,
  useDecideSettlement,
  useExpenses,
  useSettle,
  useSettlements,
  useVoidExpense,
} from '@/features/expenses/api';
import { Confetti } from '@/features/expenses/Confetti';
import { useMyPlan } from '@/features/plan/api';
import { useMembers } from '@/features/trips/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Names = (id: string) => string;

/** Phase 5: shared spending, balances and settling up (EXPENSE_AND_SETTLEMENT_LOGIC.md). */
export function MoneyPage() {
  const { tripId = '' } = useParams();
  const { trip, membership: me } = useOutletContext<TripWithMembership>();
  const expenses = useExpenses(tripId);
  const balances = useBalances(tripId);
  const settlements = useSettlements(tripId);
  const members = useMembers(tripId);
  const [adding, setAdding] = useState(false);

  if (expenses.isPending || balances.isPending || members.isPending) return <Loading rows={4} />;
  const err = expenses.error ?? balances.error ?? members.error;
  if (err) return <ErrorState error={err} retry={() => void balances.refetch()} />;
  const ms = members.data ?? [];
  const name: Names = (id) =>
    id === me.id ? 'You' : (ms.find((m) => m.id === id)?.displayName ?? 'Former member');
  const b = balances.data!;
  const cur = trip.currency;

  return (
    <div className="flex flex-col gap-6">
      <Hero b={b} meId={me.id} tripId={tripId} currency={cur} onAdd={() => setAdding(true)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <SettleUp
            tripId={tripId}
            b={b}
            settlements={settlements.data ?? []}
            meId={me.id}
            canManage={can(me.role, 'expense.manage')}
            name={name}
            currency={cur}
          />
          <BalanceBars b={b} name={name} currency={cur} meId={me.id} />
          <CategoryDonut b={b} currency={cur} />
        </div>
        <Ledger
          tripId={tripId}
          expenses={expenses.data ?? []}
          meId={me.id}
          canManage={can(me.role, 'expense.manage')}
          name={name}
          currency={cur}
          onAdd={() => setAdding(true)}
        />
      </div>
      <AnimatePresence>
        {adding && (
          <AddExpenseSheet
            tripId={tripId}
            currency={cur}
            members={ms}
            meId={me.id}
            onClose={() => setAdding(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Hero({
  b,
  meId,
  tripId,
  currency,
  onAdd,
}: {
  b: Balances;
  meId: string;
  tripId: string;
  currency: string;
  onAdd: () => void;
}) {
  const mine = useMyPlan(tripId);
  const net = b.balances.find((x) => x.memberId === meId)?.netMinor ?? 0;
  const budget = mine.data?.maxTotalMinor ?? 0;
  const used = budget ? Math.min(1, b.totals.myShareMinor / budget) : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  const tone = net > 0 ? '#8fbf9f' : net < 0 ? '#f0a58f' : '#f3d7c2';
  return (
    <section className="rv-grain relative overflow-hidden rounded-3xl bg-ink p-6 text-white shadow-lift md:p-8">
      <motion.div
        aria-hidden
        className="absolute -top-24 -left-16 size-72 rounded-full opacity-30 blur-3xl"
        style={{ background: tone }}
        animate={{ x: [0, 30, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="relative grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <p className="text-[12px] font-medium tracking-[0.14em] text-white/60 uppercase">
            {net > 0 ? 'You are owed' : net < 0 ? 'You owe' : 'Balance'}
          </p>
          <p
            className="mt-1 font-serif text-[48px] leading-none md:text-[60px]"
            style={{ color: tone }}
          >
            {net === 0 ? (
              'All square'
            ) : (
              <NumberTicker
                value={Math.abs(net)}
                format={(n) => formatMinor(Math.round(n), currency)}
              />
            )}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-white/70 tabular-nums">
            <span>You paid {formatMinor(b.totals.myPaidMinor, currency)}</span>
            <span>Your share {formatMinor(b.totals.myShareMinor, currency)}</span>
            <span>Group spent {formatMinor(b.totals.spentMinor, currency)}</span>
          </p>
          <motion.button
            type="button"
            onClick={onAdd}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink"
          >
            <Plus className="size-4" aria-hidden /> Add expense
          </motion.button>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative size-[132px]">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                className="opacity-10"
              />
              <motion.circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={used > 0.9 ? '#f0a58f' : used > 0.7 ? '#e8b04a' : '#8fbf9f'}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={c}
                initial={{ strokeDashoffset: c }}
                animate={{ strokeDashoffset: c * (1 - used) }}
                transition={{ duration: 1.2, ease: ease.out }}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              {budget ? (
                <span>
                  <span className="block font-serif text-[26px] leading-none tabular-nums">
                    {Math.round(used * 100)}%
                  </span>
                  <span className="text-[11px] text-white/60">of your budget</span>
                </span>
              ) : (
                <Wallet className="size-7 text-white/40" aria-hidden />
              )}
            </div>
          </div>
          <div className="max-w-[160px] text-[13px] text-white/70">
            {budget ? (
              <>
                <b className="text-white">
                  {formatMinor(Math.max(0, budget - b.totals.myShareMinor), currency)}
                </b>{' '}
                left of {formatMinor(budget, currency)}
              </>
            ) : (
              <>
                Set your budget in{' '}
                <Link to="../discover" className="underline">
                  Your route
                </Link>{' '}
                to track it here.
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function SettleUp({
  tripId,
  b,
  settlements,
  meId,
  canManage,
  name,
  currency,
}: {
  tripId: string;
  b: Balances;
  settlements: Settlement[];
  meId: string;
  canManage: boolean;
  name: Names;
  currency: string;
}) {
  const settle = useSettle(tripId);
  const decide = useDecideSettlement(tripId);
  const [burst, setBurst] = useState<string | null>(null);
  const pending = settlements.filter((s) => s.status === 'pending');
  const isPending = (from: string, to: string) =>
    pending.some((p) => p.fromMemberId === from && p.toMemberId === to);
  return (
    <section
      aria-labelledby="settle-h"
      className="rounded-3xl border border-border bg-surface p-5 shadow-card"
    >
      <h2 id="settle-h" className="font-serif text-[20px]">
        Settle up
      </h2>
      <p className="text-[13px] text-text-muted">
        The fewest payments to make everyone even. Calculated from the ledger.
      </p>
      {b.suggestedTransfers.length === 0 && pending.length === 0 ? (
        <motion.p
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4 flex items-center gap-2 rounded-2xl bg-[#e9f2ec] px-4 py-3 text-[14px] text-[#2f5a40]"
        >
          <Check className="size-4" aria-hidden /> Everyone is square.
        </motion.p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {b.suggestedTransfers.map((t, i) => {
              const mine = t.fromMemberId === meId || canManage;
              const waiting = isPending(t.fromMemberId, t.toMemberId);
              return (
                <motion.li
                  key={`${t.fromMemberId}-${t.toMemberId}`}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 40 }}
                  transition={{ delay: i * 0.06, duration: 0.4, ease: ease.out }}
                  className="relative overflow-hidden rounded-2xl bg-bg-subtle p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <Avatar label={name(t.fromMemberId)} />
                    <div className="relative h-8 flex-1">
                      <svg
                        viewBox="0 0 100 20"
                        preserveAspectRatio="none"
                        className="absolute inset-0 size-full"
                        aria-hidden
                      >
                        <motion.path
                          d="M2 10 C 30 0, 70 20, 98 10"
                          fill="none"
                          stroke="#c98b5e"
                          strokeWidth="1.6"
                          strokeDasharray="4 4"
                          animate={{ strokeDashoffset: [0, -16] }}
                          transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                        />
                      </svg>
                      <motion.span
                        aria-hidden
                        className="absolute top-1/2 -mt-1.5 block size-3 rounded-full bg-[#c98b5e] shadow"
                        animate={{ left: ['0%', '96%'] }}
                        transition={{
                          duration: 1.8,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: i * 0.3,
                        }}
                      />
                      <span className="absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-surface px-2 py-0.5 text-[13px] font-semibold tabular-nums shadow-sm">
                        {formatMinor(t.amountMinor, currency)}
                      </span>
                    </div>
                    <Avatar label={name(t.toMemberId)} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[13px]">
                    <span className="text-text-muted">
                      <b className="text-text">{name(t.fromMemberId)}</b> pay
                      {name(t.fromMemberId) === 'You' ? '' : 's'}{' '}
                      <b className="text-text">{name(t.toMemberId)}</b>
                    </span>
                    {waiting ? (
                      <span className="rounded-full bg-surface px-2.5 py-1 text-[12px] text-text-muted">
                        Waiting for confirmation
                      </span>
                    ) : (
                      mine && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          disabled={settle.isPending}
                          onClick={() =>
                            settle.mutate({
                              fromMemberId: t.fromMemberId,
                              toMemberId: t.toMemberId,
                              amountMinor: t.amountMinor,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-[12.5px] font-medium text-white"
                        >
                          Mark as paid <ArrowRight className="size-3.5" aria-hidden />
                        </motion.button>
                      )
                    )}
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      {settle.error && (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {settle.error.message}
        </p>
      )}

      {pending.length > 0 && (
        <div className="mt-5">
          <h3 className="text-[12px] font-medium tracking-[0.08em] text-text-muted uppercase">
            Waiting to be confirmed
          </h3>
          <ul className="mt-2 flex flex-col gap-2">
            {pending.map((s) => {
              const canDecide = s.toMemberId === meId || canManage;
              return (
                <li
                  key={s.id}
                  className="relative flex items-center gap-3 rounded-xl border border-dashed border-border-strong p-3 text-[13.5px]"
                >
                  {burst === s.id && <Confetti key={s.id} />}
                  <span className="min-w-0 flex-1">
                    <b>{name(s.fromMemberId)}</b> paid <b>{name(s.toMemberId)}</b>{' '}
                    {formatMinor(s.amountMinor, currency)}
                  </span>
                  {canDecide && (
                    <>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        aria-label="Reject"
                        onClick={() => decide.mutate({ id: s.id, decision: 'reject' })}
                        className="grid size-8 place-items-center rounded-full bg-bg-subtle text-text-muted hover:text-danger"
                      >
                        <X className="size-4" aria-hidden />
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => {
                          setBurst(s.id);
                          decide.mutate({ id: s.id, decision: 'confirm' });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-success px-3 text-[12.5px] font-medium text-white"
                      >
                        <Check className="size-3.5" aria-hidden /> Received
                      </motion.button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {decide.error && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {decide.error.message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Avatar({ label }: { label: string }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-semibold text-[#f3d7c2]"
      title={label}
    >
      {initial(label)}
    </span>
  );
}

function BalanceBars({
  b,
  name,
  currency,
  meId,
}: {
  b: Balances;
  name: Names;
  currency: string;
  meId: string;
}) {
  if (!b.balances.length) return null;
  const max = Math.max(1, ...b.balances.map((x) => Math.abs(x.netMinor)));
  return (
    <section
      aria-labelledby="bal-h"
      className="rounded-3xl border border-border bg-surface p-5 shadow-card"
    >
      <h2 id="bal-h" className="font-serif text-[20px]">
        Who’s up, who’s down
      </h2>
      <ul className="mt-4 flex flex-col gap-3">
        {[...b.balances]
          .sort((x, y) => y.netMinor - x.netMinor)
          .map((x, i) => {
            const pct = (Math.abs(x.netMinor) / max) * 50;
            const up = x.netMinor >= 0;
            return (
              <li
                key={x.memberId}
                className="grid grid-cols-[90px_1fr_92px] items-center gap-3 text-[13px]"
              >
                <span className={cn('truncate', x.memberId === meId && 'font-semibold')}>
                  {name(x.memberId)}
                </span>
                <span className="relative h-3 rounded-full bg-bg-subtle">
                  <span
                    className="absolute inset-y-[-3px] left-1/2 w-px bg-border-strong"
                    aria-hidden
                  />
                  <motion.span
                    className="absolute inset-y-0 rounded-full"
                    style={{
                      background: up ? '#5f9a76' : '#d9694f',
                      [up ? 'left' : 'right']: '50%',
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.8, ease: ease.out }}
                  />
                </span>
                <span
                  className={cn(
                    'text-right font-semibold tabular-nums',
                    up ? 'text-[#2f5a40]' : 'text-danger',
                  )}
                >
                  {up ? '+' : '−'}
                  {formatMinor(Math.abs(x.netMinor), currency)}
                </span>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

function CategoryDonut({ b, currency }: { b: Balances; currency: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const entries = (
    Object.entries(b.totals.byCategory) as [ExpenseCategory | 'uncategorised', number][]
  ).filter(([, v]) => v > 0);
  if (!entries.length) return null;
  const total = entries.reduce((s, [, v]) => s + v, 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const color = (k: string) =>
    k === 'uncategorised' ? '#b8b2a7' : CATEGORY_META[k as ExpenseCategory].color;
  const label = (k: string) =>
    k === 'uncategorised' ? 'Uncategorised' : CATEGORY_META[k as ExpenseCategory].label;
  const focus = entries.find(([k]) => k === hover);
  return (
    <section
      aria-labelledby="cat-h"
      className="rounded-3xl border border-border bg-surface p-5 shadow-card"
    >
      <h2 id="cat-h" className="font-serif text-[20px]">
        Where it went
      </h2>
      <div className="mt-4 grid grid-cols-[140px_1fr] items-center gap-5">
        <div className="relative size-[140px]">
          <svg
            viewBox="0 0 120 120"
            className="size-full -rotate-90"
            role="img"
            aria-label={entries
              .map(([k, v]) => `${label(k)} ${Math.round((v / total) * 100)}%`)
              .join(', ')}
          >
            {entries.map(([k, v], i) => {
              const len = (v / total) * c;
              const seg = (
                <motion.circle
                  key={k}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={color(k)}
                  strokeWidth={hover === k ? 16 : 12}
                  strokeDasharray={`${len} ${c - len}`}
                  initial={{ strokeDashoffset: c, opacity: 0 }}
                  animate={{ strokeDashoffset: -offset, opacity: hover && hover !== k ? 0.35 : 1 }}
                  transition={{ delay: i * 0.12, duration: 0.9, ease: ease.out }}
                  onMouseEnter={() => setHover(k)}
                  onMouseLeave={() => setHover(null)}
                />
              );
              offset += len;
              return seg;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <span>
              <span className="block text-[11px] text-text-muted">
                {focus ? label(focus[0]) : 'Total'}
              </span>
              <span className="font-serif text-[17px] tabular-nums">
                {formatMinor(focus ? focus[1] : total, currency)}
              </span>
            </span>
          </div>
        </div>
        <ul className="flex flex-col gap-1.5">
          {entries.map(([k, v]) => (
            <li
              key={k}
              onMouseEnter={() => setHover(k)}
              onMouseLeave={() => setHover(null)}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-1 text-[13px] transition-colors',
                hover === k && 'bg-bg-subtle',
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: color(k) }} />
              <span className="flex-1">{label(k)}</span>
              <span className="text-text-muted tabular-nums">{Math.round((v / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Ledger({
  tripId,
  expenses,
  meId,
  canManage,
  name,
  currency,
  onAdd,
}: {
  tripId: string;
  expenses: Expense[];
  meId: string;
  canManage: boolean;
  name: Names;
  currency: string;
  onAdd: () => void;
}) {
  const voidE = useVoidExpense(tripId);
  const days = [...new Set(expenses.map((e) => e.expenseDate))];
  return (
    <section
      aria-labelledby="ledger-h"
      className="rounded-3xl border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-center justify-between">
        <h2 id="ledger-h" className="font-serif text-[20px]">
          Ledger
        </h2>
        <span className="text-[13px] text-text-muted">
          {expenses.filter((e) => e.status === 'active').length} expenses
        </span>
      </div>
      {expenses.length === 0 ? (
        <button
          type="button"
          onClick={onAdd}
          className="mt-4 grid w-full place-items-center gap-2 rounded-2xl border-2 border-dashed border-border-strong p-10 text-text-muted transition-colors hover:border-primary hover:text-primary"
        >
          <Receipt className="size-8" aria-hidden />
          <span className="font-medium">Log the first expense</span>
          <span className="text-[13px]">
            Fuel, a dinner, the villa deposit — split it any way you like.
          </span>
        </button>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {days.map((d) => (
            <div key={d}>
              <p className="sticky top-16 z-[1] mb-2 inline-block rounded-full bg-bg-subtle px-2.5 py-0.5 text-[12px] font-medium text-text-muted">
                {formatDate(d)}
              </p>
              <ul className="flex flex-col gap-2">
                <AnimatePresence initial={false}>
                  {expenses
                    .filter((e) => e.expenseDate === d)
                    .map((e, i) => {
                      const meta = e.category ? CATEGORY_META[e.category] : null;
                      const Icon = meta?.icon ?? Receipt;
                      const myShare = e.shares.find((s) => s.memberId === meId)?.shareMinor;
                      const voided = e.status === 'voided';
                      return (
                        <motion.li
                          key={e.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: voided ? 0.5 : 1, y: 0 }}
                          transition={{ delay: i * 0.04, duration: 0.35, ease: ease.out }}
                          className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-bg-subtle"
                        >
                          <motion.span
                            whileHover={{ rotate: -8, scale: 1.08 }}
                            className="grid size-11 shrink-0 place-items-center rounded-xl text-white"
                            style={{ background: meta?.color ?? '#b8b2a7' }}
                          >
                            <Icon className="size-5" aria-hidden />
                          </motion.span>
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                'truncate text-[14.5px] font-semibold',
                                voided && 'line-through',
                              )}
                            >
                              {e.title}
                            </p>
                            <p className="truncate text-[12.5px] text-text-muted">
                              {name(e.paidByMemberId)} paid · split{' '}
                              {e.splitMode === 'equal'
                                ? `equally by ${e.shares.length}`
                                : `by ${e.splitMode}`}
                              {voided && ' · voided'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p
                              className={cn(
                                'text-[14.5px] font-semibold tabular-nums',
                                voided && 'line-through',
                              )}
                            >
                              {formatMinor(e.amountMinor, currency)}
                            </p>
                            {myShare !== undefined && !voided && (
                              <p className="text-[12px] text-text-muted tabular-nums">
                                you {formatMinor(myShare, currency)}
                              </p>
                            )}
                          </div>
                          {!voided && (e.createdByMemberId === meId || canManage) && (
                            <button
                              type="button"
                              aria-label={`Void ${e.title}`}
                              title="Void (kept in history)"
                              onClick={() => voidE.mutate(e.id)}
                              className="grid size-8 place-items-center rounded-full text-text-faint opacity-60 transition-opacity group-hover:opacity-100 md:opacity-0 hover:text-danger focus:opacity-100"
                            >
                              <Ban className="size-4" aria-hidden />
                            </button>
                          )}
                        </motion.li>
                      );
                    })}
                </AnimatePresence>
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
