import type { DateInsights } from '@rendezvous/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Lightbulb } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { api } from '@/lib/api';

const regionNames = new Intl.DisplayNames(undefined, { type: 'region' });
// Every ISO 3166 alpha-2 code the runtime can name (Intl has no direct list).
const COUNTRIES = Array.from({ length: 26 * 26 }, (_, i) =>
  String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26)),
)
  .map((code) => ({ code, name: regionNames.of(code) ?? code }))
  .filter((c) => c.name !== c.code && !/unknown/i.test(c.name))
  .sort((a, b) => a.name.localeCompare(b.name));
const guess = () => new Intl.Locale(navigator.language).maximize().region ?? 'IN';

/** Live tips while choosing trip dates (D-026): nights, weekends, holidays and festivals. */
export function DateTips({ startDate, endDate }: { startDate?: string; endDate?: string }) {
  const [country, setCountry] = useState(guess);
  const ok = !!startDate && !!endDate && endDate > startDate;
  const q = useQuery({
    queryKey: ['date-insights', country, startDate, endDate],
    enabled: ok,
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: () =>
      api<DateInsights>(
        `/insights/dates?${new URLSearchParams({ country, startDate: startDate!, endDate: endDate! })}`,
      ),
  });
  return (
    <AnimatePresence>
      {ok && (
        <motion.aside
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
          aria-live="polite"
        >
          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[14px] font-semibold">
                <Lightbulb className="size-4 text-accent" aria-hidden /> Date check
              </p>
              <label className="flex items-center gap-2 text-[12px] text-text-muted">
                Travelling in
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="h-8 max-w-[160px] rounded-sm border border-border-strong bg-surface px-1"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {q.data ? (
              <>
                <p className="mt-2 text-[13px] text-text-muted tabular-nums">
                  {q.data.nights} {q.data.nights === 1 ? 'night' : 'nights'} · {q.data.weekendDays}{' '}
                  weekend {q.data.weekendDays === 1 ? 'day' : 'days'}
                </p>
                {q.data.holidays && q.data.holidays.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {q.data.holidays.map((h, i) => (
                      <motion.li
                        key={h.name + h.date}
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{
                          delay: i * 0.05,
                          type: 'spring',
                          stiffness: 400,
                          damping: 22,
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] ${h.major ? 'bg-accent-soft' : 'bg-bg-subtle text-text-muted'}`}
                      >
                        <CalendarDays className="size-3" aria-hidden /> {h.name} · {h.date.slice(5)}
                      </motion.li>
                    ))}
                  </ul>
                )}
                <ul className="mt-2 flex flex-col gap-1">
                  {q.data.tips.map((t) => (
                    <li key={t} className="text-[13px]">
                      • {t}
                    </li>
                  ))}
                  {q.data.tips.length === 0 && (
                    <li className="text-[13px] text-text-muted">
                      No holidays or festivals in these dates — a calmer window.
                    </li>
                  )}
                </ul>
                <p className="mt-2 text-[11px] text-text-faint">
                  Estimate · holidays from Calendarific
                </p>
              </>
            ) : q.isFetching ? (
              <p className="mt-2 animate-pulse text-[13px] text-text-muted">
                Checking holidays and festivals…
              </p>
            ) : null}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
