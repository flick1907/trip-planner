import { ArrowRight } from 'lucide-react';
import { budget, formatMoney, sampleTrip } from '../content';

export function BudgetPanel() {
  const planned = budget.categories.reduce((a, c) => a + c.plannedMinor, 0);
  const pct = Math.round((planned / budget.totalMinor) * 100);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <p className="text-[13px] text-text-muted">Planned vs. budget</p>
        <p className="mt-1 font-serif text-[28px] leading-9 tabular-nums">
          {formatMoney(planned)}{' '}
          <span className="text-[15px] text-text-muted">of {formatMoney(budget.totalMinor)}</span>
        </p>
        <div
          className="mt-3 h-2 overflow-hidden rounded-sm bg-bg-subtle"
          role="img"
          aria-label={`${pct}% of budget planned`}
        >
          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          {budget.categories.map((c) => (
            <div key={c.label} className="flex justify-between border-b border-border pb-1.5">
              <dt className="text-text-muted">{c.label}</dt>
              <dd className="tabular-nums">{formatMoney(c.plannedMinor)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[12px] text-text-faint">
          {formatMoney(Math.round(planned / sampleTrip.members.length))} per person · calculated
          estimate
        </p>
      </div>
      <div>
        <p className="text-[13px] text-text-muted">Settle up</p>
        <ul className="mt-2 flex flex-col gap-2">
          {budget.transfers.map((t) => (
            <li
              key={t.from}
              className="flex items-center justify-between rounded-md border border-border bg-surface px-3 py-2.5"
            >
              <span className="inline-flex items-center gap-2">
                {t.from}{' '}
                <ArrowRight
                  className="size-4 text-text-muted"
                  strokeWidth={1.75}
                  aria-label="pays"
                />{' '}
                {t.to}
              </span>
              <span className="font-medium tabular-nums">{formatMoney(t.amountMinor)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-text-faint">
          Fewest transfers to settle everyone, worked out to the cent.
        </p>
      </div>
    </div>
  );
}
