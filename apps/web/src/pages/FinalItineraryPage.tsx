import {
  formatMinor,
  type FinalDay,
  type FinalItinerary,
  type FinalWarning,
} from '@rendezvous/shared';
import { AlertTriangle, BedDouble, Clock, Gavel, MapPin, Printer } from 'lucide-react';
import { motion, useScroll, useSpring } from 'motion/react';
import { Link, useParams } from 'react-router';
import { ease } from '@/components/motion';
import { ErrorState, Loading } from '@/components/ui/states';
import { useFinalItinerary } from '@/features/final/api';
import { formatDate, formatDateTime, formatRange } from '@/lib/format';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' });
const dayName = (iso: string) => weekday.format(new Date(`${iso}T00:00:00Z`));
const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.6, ease: ease.out },
} as const;

/** Phase 8a: read-only final itinerary from planned/confirmed data, printable on A4 (UI_UX_GUIDELINES §13). */
export function FinalItineraryPage() {
  const { tripId = '' } = useParams();
  const { data, isPending, error, refetch } = useFinalItinerary(tripId);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  if (isPending) return <Loading rows={5} />;
  if (error) return <ErrorState error={error} retry={() => void refetch()} />;
  const f = data;
  const planned = f.days.reduce((n, d) => n + d.items.length, 0);
  const proposed = f.warnings.filter((w) => w.kind === 'proposed_item');
  const checks = f.warnings.filter((w) => w.kind !== 'proposed_item');

  return (
    <div className="rv-print mx-auto max-w-[820px]">
      <motion.div
        aria-hidden
        style={{ scaleX: progress }}
        className="fixed inset-x-0 top-0 z-40 h-[3px] origin-left bg-primary print:hidden"
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-[13px] text-text-muted">
          Only planned and confirmed plans appear here. Proposals go to the appendix.
        </p>
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => window.print()}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-white shadow-card"
        >
          <Printer className="size-4" aria-hidden /> Print / Save PDF
        </motion.button>
      </div>

      {(checks.length > 0 || proposed.length > 0) && <Checklist warnings={f.warnings} />}

      <article className="overflow-hidden rounded-[28px] border border-border bg-surface shadow-lift print:rounded-none print:border-0 print:shadow-none">
        <Cover f={f} planned={planned} />
        <div className="flex flex-col gap-10 px-6 py-8 md:px-12 print:px-0">
          <ol className="relative flex flex-col gap-10">
            <span
              aria-hidden
              className="absolute top-2 bottom-2 left-[27px] w-px bg-gradient-to-b from-primary/50 via-border to-transparent print:hidden"
            />
            {f.days.map((d) => (
              <Day key={d.date} d={d} currency={f.trip.currency} />
            ))}
          </ol>
          {f.accommodation.length > 0 && <Stays f={f} />}
          {f.decisions.length > 0 && <Decisions f={f} />}
          {proposed.length > 0 && <Appendix items={proposed} />}
          <footer className="border-t border-border pt-5 text-[12px] text-text-faint">
            Generated {formatDateTime(f.generatedAt)} from planned and confirmed data. Costs are
            estimates (calculated), not bookings.
          </footer>
        </div>
      </article>
    </div>
  );
}

function Cover({ f, planned }: { f: FinalItinerary; planned: number }) {
  const stats = [
    { k: 'Days', v: String(f.days.length) },
    { k: 'Planned stops', v: String(planned) },
    { k: 'Stays', v: String(f.accommodation.length) },
    { k: 'Estimated', v: formatMinor(f.totals.estimatedMinor, f.totals.currency) },
  ];
  return (
    <header className="rv-grain relative overflow-hidden bg-ink px-6 pt-10 pb-8 text-white md:px-12 print:bg-white print:px-0 print:text-ink">
      <motion.div
        aria-hidden
        className="absolute -top-28 -right-20 size-80 rounded-full bg-primary/40 blur-3xl print:hidden"
        animate={{ scale: [1, 1.15, 1], x: [0, -20, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <p className="relative text-[12px] tracking-[0.2em] text-white/55 uppercase print:text-text-muted">
        Final itinerary
      </p>
      <motion.h1
        initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.8, ease: ease.out }}
        className="relative mt-2 font-serif text-[40px] leading-[1.05] md:text-[56px]"
      >
        {f.trip.name}
      </motion.h1>
      <p className="relative mt-2 text-[15px] text-white/70 tabular-nums print:text-text-muted">
        {formatRange(f.trip.startDate, f.trip.endDate)}
      </p>
      <dl className="relative mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 md:grid-cols-4 print:bg-border">
        {stats.map((s, i) => (
          <motion.div
            key={s.k}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.08, duration: 0.5, ease: ease.out }}
            className="bg-ink/60 px-4 py-3 backdrop-blur print:bg-white"
          >
            <dt className="text-[11px] tracking-[0.08em] text-white/55 uppercase print:text-text-muted">
              {s.k}
            </dt>
            <dd className="mt-0.5 font-serif text-[22px] tabular-nums">{s.v}</dd>
          </motion.div>
        ))}
      </dl>
    </header>
  );
}

function Day({ d, currency }: { d: FinalDay; currency: string }) {
  return (
    <motion.li {...reveal} className="relative grid grid-cols-[56px_1fr] gap-4">
      <div className="relative z-[1] grid size-14 place-items-center rounded-2xl bg-ink text-center text-white shadow-card print:border print:border-ink print:bg-white print:text-ink print:shadow-none">
        <span>
          <span className="block text-[10px] tracking-[0.1em] text-white/60 uppercase print:text-text-muted">
            Day
          </span>
          <span className="block font-serif text-[22px] leading-none">{d.dayNumber}</span>
        </span>
      </div>
      <section aria-label={`Day ${d.dayNumber}`}>
        <h2 className="font-serif text-[22px] leading-tight">{dayName(d.date)}</h2>
        <p className="text-[13px] text-text-muted">{formatDate(d.date)}</p>
        {d.notes && <p className="mt-2 text-[14px] text-text-muted italic">{d.notes}</p>}
        {d.items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border-strong px-4 py-3 text-[14px] text-text-faint">
            Free day — nothing planned yet.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {d.items.map((it, i) => (
              <motion.li
                key={it.id}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05, duration: 0.45, ease: ease.out }}
                className="grid grid-cols-[96px_1fr_auto] items-baseline gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-bg-subtle"
              >
                <span className="text-[13px] font-semibold whitespace-nowrap text-primary tabular-nums">
                  {it.startTime ? (
                    `${it.startTime}${it.endTime ? `–${it.endTime}` : ''}`
                  ) : (
                    <span className="font-normal text-text-faint">Any time</span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">{it.title}</span>
                  {it.place && (
                    <span className="flex items-center gap-1 text-[12.5px] text-text-muted">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{it.place.address ?? it.place.name}</span>
                    </span>
                  )}
                  {it.notes && (
                    <span className="mt-0.5 block text-[13px] text-text-muted">{it.notes}</span>
                  )}
                </span>
                <span className="text-right text-[13px] text-text-muted tabular-nums">
                  {it.estimatedCostMinor != null && (
                    <>
                      ~{formatMinor(it.estimatedCostMinor, it.currency ?? currency)}
                      <span className="block text-[10.5px] text-text-faint">estimate</span>
                    </>
                  )}
                  {it.durationMinutes != null && !it.endTime && (
                    <span className="flex items-center justify-end gap-1 text-[12px]">
                      <Clock className="size-3" aria-hidden /> {it.durationMinutes} min
                    </span>
                  )}
                </span>
              </motion.li>
            ))}
          </ul>
        )}
        {d.accommodation.map((s) => (
          <p
            key={s.id}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#e8eef6] px-3 py-1.5 text-[13px] text-[#2f4a6b]"
          >
            <BedDouble className="size-4" aria-hidden /> Night at <b>{s.title}</b>
          </p>
        ))}
      </section>
    </motion.li>
  );
}

function Stays({ f }: { f: FinalItinerary }) {
  return (
    <motion.section {...reveal} aria-labelledby="stays-h">
      <h2 id="stays-h" className="font-serif text-[24px]">
        Where you’re staying
      </h2>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {f.accommodation.map((s) => (
          <li key={s.id} className="rounded-2xl border border-border p-4">
            <p className="flex items-center gap-2 font-semibold">
              <BedDouble className="size-4 text-[#4a6b8f]" aria-hidden /> {s.title}
            </p>
            {(s.place.address ?? s.place.name) !== s.title && (
              <p className="mt-1 text-[13px] text-text-muted">{s.place.address ?? s.place.name}</p>
            )}
            <p className="mt-2 text-[13px] tabular-nums">
              {s.startDate ? formatRange(s.startDate, s.endDate ?? s.startDate) : 'Dates not set'}
              {s.estimatedCostMinor != null && (
                <span className="text-text-muted">
                  {' '}
                  · ~{formatMinor(s.estimatedCostMinor, s.currency ?? f.trip.currency)} estimate
                </span>
              )}
            </p>
          </li>
        ))}
      </ul>
    </motion.section>
  );
}

function Decisions({ f }: { f: FinalItinerary }) {
  return (
    <motion.section {...reveal} aria-labelledby="dec-h">
      <h2 id="dec-h" className="font-serif text-[24px]">
        What the group decided
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {f.decisions.map((d) => (
          <li key={d.pollId} className="flex items-start gap-3 rounded-2xl bg-bg-subtle p-4">
            <Gavel className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 text-[14px]">
              <span className="text-text-muted">{d.title}</span> → <b>{d.choice}</b>
              {d.rationale && (
                <span className="block text-[13px] text-text-muted">“{d.rationale}”</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </motion.section>
  );
}

function Appendix({ items }: { items: FinalWarning[] }) {
  return (
    <motion.section
      {...reveal}
      aria-labelledby="prop-h"
      className="rounded-2xl border border-dashed border-border-strong p-5"
    >
      <h2 id="prop-h" className="font-serif text-[20px]">
        Proposed (not confirmed)
      </h2>
      <p className="text-[13px] text-text-muted">
        Suggestions still waiting for an organiser. Not part of the plan above.
      </p>
      <ul className="mt-3 flex flex-col gap-1 text-[14px]">
        {items.map(
          (w) =>
            w.kind === 'proposed_item' && (
              <li key={w.itemId}>
                <span className="text-text-muted tabular-nums">{formatDate(w.date)}</span> ·{' '}
                {w.title}
              </li>
            ),
        )}
      </ul>
    </motion.section>
  );
}

const warnText = (w: FinalWarning) => {
  switch (w.kind) {
    case 'proposed_item':
      return `“${w.title}” is still a proposal`;
    case 'no_time':
      return `“${w.title}” on ${formatDate(w.date)} has no time`;
    case 'no_stay':
      return `No confirmed stay for the night of ${formatDate(w.date)}`;
    case 'undated_stay':
      return `Stay “${w.title}” has no dates`;
  }
};

function Checklist({ warnings }: { warnings: FinalWarning[] }) {
  return (
    <motion.aside
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-5 rounded-2xl border border-[#ecd9a8] bg-[#fdf6e4] p-4 print:hidden"
      aria-labelledby="chk-h"
    >
      <h2 id="chk-h" className="flex items-center gap-2 text-[14px] font-semibold text-[#7a5a12]">
        <AlertTriangle className="size-4" aria-hidden /> Before you share · {warnings.length} to
        review
      </h2>
      <ul className="mt-2 grid gap-1 text-[13.5px] text-[#6b5320] md:grid-cols-2">
        {warnings.slice(0, 8).map((w, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 + i * 0.04 }}
            className="flex items-start gap-1.5"
          >
            <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#c9a13b]" />
            {warnText(w)}
          </motion.li>
        ))}
      </ul>
      {warnings.length > 8 && (
        <p className="mt-1 text-[12.5px] text-[#7a5a12]">…and {warnings.length - 8} more.</p>
      )}
      <p className="mt-3 flex flex-wrap gap-3 text-[13px] font-medium">
        <Link to="../itinerary" className="underline">
          Fix in Itinerary
        </Link>
        <Link to="../discover" className="underline">
          Confirm stays in Discover
        </Link>
      </p>
    </motion.aside>
  );
}
