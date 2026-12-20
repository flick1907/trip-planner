import {
  computeShares,
  currencyExponent,
  expenseCategory,
  formatMinor,
  parseMoneyInput,
  SplitError,
  type ExpenseCategory,
  type Member,
  type SplitMode,
} from '@rendezvous/shared';
import { BedDouble, Bus, Check, Mountain, Package, UtensilsCrossed, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ease } from '@/components/motion';
import { cn } from '@/lib/utils';
import { useAddExpense } from './api';

export const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; icon: typeof BedDouble; color: string }
> = {
  accommodation: { label: 'Stay', icon: BedDouble, color: '#4b6a88' },
  transport: { label: 'Travel', icon: Bus, color: '#c98b5e' },
  activities: { label: 'Activities', icon: Mountain, color: '#5f7d6b' },
  food: { label: 'Food', icon: UtensilsCrossed, color: '#d9a23f' },
  other: { label: 'Other', icon: Package, color: '#8a7f9a' },
};
const MODES: { id: SplitMode; label: string; hint: string }[] = [
  { id: 'equal', label: 'Equally', hint: 'Everyone ticked pays the same' },
  { id: 'exact', label: 'Amounts', hint: 'Type what each person owes' },
  { id: 'percent', label: 'Percent', hint: 'Must add up to 100%' },
  { id: 'shares', label: 'Shares', hint: 'e.g. 2 for a couple, 1 for a single' },
];

export const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?';

/** Percent text → basis points ("33.33" → 3333), string-parsed like money. */
const toBp = (t: string) => {
  const m = t.trim().match(/^(\d{1,3})(?:\.(\d{0,2}))?$/);
  return m ? Number(m[1]! + (m[2] ?? '').padEnd(2, '0')) : null;
};

export function AddExpenseSheet({
  tripId,
  currency,
  members,
  meId,
  onClose,
}: {
  tripId: string;
  currency: string;
  members: Member[];
  meId: string;
  onClose: () => void;
}) {
  const active = members.filter((m) => m.status === 'active');
  const add = useAddExpense(tripId);
  const [amountText, setAmountText] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [payer, setPayer] = useState(meId);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<SplitMode>('equal');
  const [included, setIncluded] = useState<Set<string>>(() => new Set(active.map((m) => m.id)));
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const amountMinor = amountText.trim() ? parseMoneyInput(amountText, currency) : null;
  const people = active.filter((m) => included.has(m.id));

  // Live preview with the exact engine the server uses.
  const preview = useMemo(() => {
    if (!amountMinor || !people.length) return { shares: null, error: null as string | null };
    const parsed = people.map((m) => {
      const t = values[m.id] ?? '';
      const value =
        mode === 'equal'
          ? undefined
          : mode === 'exact'
            ? (parseMoneyInput(t || '0', currency) ?? NaN)
            : mode === 'percent'
              ? (toBp(t || '0') ?? NaN)
              : Number(t || '0');
      return { memberId: m.id, value };
    });
    try {
      return { shares: computeShares(amountMinor, mode, parsed), error: null };
    } catch (e) {
      if (e instanceof SplitError) return { shares: null, error: e.message };
      throw e;
    }
  }, [amountMinor, people, values, mode, currency]);

  const canSave = !!amountMinor && title.trim() && preview.shares && !add.isPending;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || !amountMinor) return;
    const participants = people.map((m) => {
      const t = values[m.id] ?? '';
      const value =
        mode === 'equal'
          ? undefined
          : mode === 'exact'
            ? (parseMoneyInput(t || '0', currency) ?? 0)
            : mode === 'percent'
              ? (toBp(t || '0') ?? 0)
              : Number(t || '0');
      return value === undefined ? { memberId: m.id } : { memberId: m.id, value };
    });
    add.mutate(
      {
        title: title.trim(),
        amountMinor,
        paidByMemberId: payer,
        splitMode: mode,
        expenseDate: date,
        participants,
        category,
      },
      { onSuccess: onClose },
    );
  };
  const symbol = new Intl.NumberFormat(undefined, { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value;
  const maxShare = Math.max(1, ...(preview.shares?.map((s) => s.shareMinor) ?? [1]));

  return (
    <>
      <motion.div
        className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label="Add an expense"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92vh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-lift sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-3 sm:max-h-none sm:w-[460px] sm:rounded-3xl"
      >
        <header className="rv-grain relative bg-ink px-5 pt-5 pb-6 text-white">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-[20px]">Add an expense</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <label className="mt-5 flex items-baseline justify-center gap-1">
            <span className="sr-only">Amount ({currency})</span>
            <span className="font-serif text-[28px] text-white/60">{symbol}</span>
            <input
              autoFocus
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="0"
              style={{ width: `${Math.max(1, amountText.length) + 0.6}ch` }}
              className="max-w-[80%] bg-transparent text-center font-serif text-[52px] leading-none tabular-nums outline-none placeholder:text-white/25"
            />
          </label>
          {amountText.trim() && amountMinor === null && (
            <p className="mt-1 text-center text-[12px] text-[#e8a08a]">
              Enter an amount like {currencyExponent(currency) ? '1250.50' : '1250'}
            </p>
          )}
        </header>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            aria-label="What was it for?"
            placeholder="What was it for? e.g. Dinner at the beach shack"
            className="h-11 rounded-xl border border-border-strong bg-bg px-3 text-[15px] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />

          <fieldset>
            <legend className="mb-2 text-[12px] font-medium tracking-[0.08em] text-text-muted uppercase">
              Category
            </legend>
            <div className="flex flex-wrap gap-2">
              {expenseCategory.options.map((c) => {
                const m = CATEGORY_META[c];
                const on = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCategory(c)}
                    className={cn(
                      'relative inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
                      on
                        ? 'border-transparent text-white'
                        : 'border-border text-text-muted hover:text-text',
                    )}
                  >
                    {on && (
                      <motion.span
                        layoutId="cat-pill"
                        className="absolute inset-0 rounded-full"
                        style={{ background: m.color }}
                        transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                      />
                    )}
                    <m.icon className="relative size-4" aria-hidden />
                    <span className="relative">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-[1fr_auto] gap-3">
            <fieldset>
              <legend className="mb-2 text-[12px] font-medium tracking-[0.08em] text-text-muted uppercase">
                Paid by
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {active.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={payer === m.id}
                    onClick={() => setPayer(m.id)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-full pr-3 pl-1 text-[13px] transition-colors',
                      payer === m.id ? 'bg-ink text-white' : 'bg-bg-subtle text-text-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-6 place-items-center rounded-full text-[11px] font-semibold',
                        payer === m.id ? 'bg-[#f3d7c2] text-ink' : 'bg-surface',
                      )}
                    >
                      {initial(m.displayName)}
                    </span>
                    {m.id === meId ? 'You' : m.displayName.split(' ')[0]}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-2 text-[12px] font-medium tracking-[0.08em] text-text-muted uppercase">
              Date
              <input
                type="date"
                value={date}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 rounded-md border border-border bg-bg px-2 text-[13px] tracking-normal text-text normal-case"
              />
            </label>
          </div>

          <fieldset>
            <legend className="mb-2 text-[12px] font-medium tracking-[0.08em] text-text-muted uppercase">
              Split
            </legend>
            <div role="radiogroup" className="grid grid-cols-4 rounded-full bg-bg-subtle p-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className="relative h-8 rounded-full text-[12.5px] font-medium"
                >
                  {mode === m.id && (
                    <motion.span
                      layoutId="split-pill"
                      className="absolute inset-0 rounded-full bg-surface shadow-sm"
                      transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                    />
                  )}
                  <span className={cn('relative', mode === m.id ? 'text-text' : 'text-text-muted')}>
                    {m.label}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[12px] text-text-muted">
              {MODES.find((m) => m.id === mode)!.hint}
            </p>

            <ul className="mt-3 flex flex-col gap-2">
              {active.map((m) => {
                const on = included.has(m.id);
                const share = preview.shares?.find((s) => s.memberId === m.id)?.shareMinor;
                return (
                  <li
                    key={m.id}
                    className={cn(
                      'rounded-xl border p-2.5 transition-colors',
                      on
                        ? 'border-border bg-surface'
                        : 'border-dashed border-border bg-bg-subtle opacity-60',
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${on ? 'Remove' : 'Include'} ${m.displayName}`}
                        onClick={() =>
                          setIncluded((s) => {
                            const n = new Set(s);
                            if (n.has(m.id)) n.delete(m.id);
                            else n.add(m.id);
                            return n;
                          })
                        }
                        className={cn(
                          'grid size-6 place-items-center rounded-md border transition-colors',
                          on ? 'border-primary bg-primary text-white' : 'border-border-strong',
                        )}
                      >
                        {on && <Check className="size-3.5" aria-hidden />}
                      </button>
                      <span className="grid size-7 place-items-center rounded-full bg-bg-subtle text-[12px] font-semibold">
                        {initial(m.displayName)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px]">
                        {m.id === meId ? 'You' : m.displayName}
                      </span>
                      {on && mode !== 'equal' && (
                        <input
                          inputMode="decimal"
                          aria-label={`${m.displayName}: ${mode === 'exact' ? 'amount' : mode === 'percent' ? 'percent' : 'shares'}`}
                          value={values[m.id] ?? ''}
                          onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))}
                          placeholder={mode === 'percent' ? '%' : mode === 'shares' ? '1' : '0'}
                          className="h-8 w-20 rounded-md border border-border-strong bg-bg px-2 text-right text-[13px] tabular-nums"
                        />
                      )}
                      <span className="w-24 text-right text-[13px] font-semibold tabular-nums">
                        {on && share !== undefined ? formatMinor(share, currency) : ''}
                      </span>
                    </div>
                    {on && share !== undefined && (
                      <div className="mt-2 ml-[68px] h-1 overflow-hidden rounded-full bg-bg-subtle">
                        <motion.div
                          className="h-full rounded-full bg-primary"
                          animate={{ width: `${(share / maxShare) * 100}%` }}
                          transition={{ duration: 0.4, ease: ease.out }}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <AnimatePresence>
              {preview.error && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  role="alert"
                  className="mt-2 text-[13px] text-danger"
                >
                  {preview.error}
                </motion.p>
              )}
            </AnimatePresence>
          </fieldset>
          {add.error && (
            <p role="alert" className="text-[13px] text-danger">
              {add.error.message}
            </p>
          )}
        </div>

        <footer className="border-t border-border p-4">
          <motion.button
            type="submit"
            disabled={!canSave}
            whileTap={{ scale: 0.98 }}
            className="h-12 w-full rounded-full bg-ink text-[15px] font-semibold text-white transition-opacity disabled:opacity-40"
          >
            {add.isPending
              ? 'Saving…'
              : amountMinor
                ? `Add ${formatMinor(amountMinor, currency)}`
                : 'Add expense'}
          </motion.button>
        </footer>
      </motion.form>
    </>
  );
}
