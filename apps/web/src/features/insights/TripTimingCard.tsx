import type { CrowdLevel, PlaceInsights } from '@rendezvous/shared';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  CloudSnow,
  Info,
  Sparkles,
  ThermometerSun,
  TrendingUp,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Skeleton } from '@/components/ui/states';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = {
  name: string;
  lat: number;
  lng: number;
  startDate: string;
  endDate: string;
  className?: string;
};

export function usePlaceInsights({ name, lat, lng, startDate, endDate }: Omit<Props, 'className'>) {
  const qs = new URLSearchParams({ name, lat: String(lat), lng: String(lng), startDate, endDate });
  return useQuery({
    queryKey: ['insights', name, lat, lng, startDate, endDate],
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: () => api<PlaceInsights>(`/places/insights?${qs}`),
  });
}

const CROWD: Record<CrowdLevel, { label: string; fill: number; tone: string }> = {
  low: { label: 'Quiet', fill: 0.22, tone: 'bg-success' },
  normal: { label: 'Typical', fill: 0.45, tone: 'bg-primary' },
  high: { label: 'Busy', fill: 0.72, tone: 'bg-warning' },
  peak: { label: 'Peak season', fill: 0.95, tone: 'bg-danger' },
};
const ease = [0.22, 1, 0.36, 1] as const;

/** "Trip timing" insights (D-026): calculated from public data, always labelled as an estimate. */
export function TripTimingCard(props: Props) {
  const q = usePlaceInsights(props);
  if (q.isPending)
    return (
      <div
        className={cn('rounded-lg border border-border bg-surface p-4', props.className)}
        aria-busy
      >
        <p className="mb-3 flex items-center gap-2 text-[13px] text-text-muted">
          <Sparkles className="size-4 animate-pulse text-accent" aria-hidden /> Reading past
          seasons, holidays and weather…
        </p>
        <Skeleton className="h-24" />
      </div>
    );
  if (q.error || !q.data) return null; // insights are optional; never block suggesting
  const d = q.data;
  const crowd = CROWD[d.crowd.level];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease }}
      aria-label={`Trip timing for ${props.name}`}
      className={cn(
        'relative overflow-hidden rounded-lg border border-border bg-surface p-4',
        props.className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-accent-soft opacity-60 blur-2xl"
      />
      <header className="relative flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <Sparkles className="size-4 text-accent" aria-hidden /> Trip timing
        </h3>
        <span className="rounded-sm bg-bg-subtle px-1.5 py-0.5 text-[11px] text-text-muted">
          Estimate · calculated
        </span>
      </header>

      <div className="relative mt-4 grid grid-cols-2 gap-4">
        <Meter
          icon={<Users className="size-4" aria-hidden />}
          label="Crowds"
          value={crowd.label}
          fill={crowd.fill}
          tone={crowd.tone}
        />
        <Meter
          icon={<TrendingUp className="size-4" aria-hidden />}
          label="Stay prices"
          value={d.price.level === 'typical' ? 'Typical' : `~${d.price.low}–${d.price.high}×`}
          fill={Math.min((d.price.low + d.price.high) / 2 / 2.2, 1)}
          tone={
            d.price.level === 'below'
              ? 'bg-success'
              : d.price.level === 'typical'
                ? 'bg-primary'
                : d.price.level === 'above'
                  ? 'bg-warning'
                  : 'bg-danger'
          }
          delay={0.1}
        />
      </div>

      {d.demand && d.demand.series.length > 2 && <Sparkline series={d.demand.series} />}

      {d.holidays && d.holidays.length > 0 && (
        <ul className="relative mt-4 flex flex-wrap gap-1.5" aria-label="Holidays in your dates">
          {d.holidays.slice(0, 6).map((h, i) => (
            <motion.li
              key={h.name + h.date}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.25 + i * 0.06, type: 'spring', stiffness: 400, damping: 22 }}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px]',
                h.major ? 'bg-accent-soft text-text' : 'bg-bg-subtle text-text-muted',
              )}
            >
              <CalendarDays className="size-3" aria-hidden />
              {h.name} · {formatDate(h.date).replace(/ \d{4}$/, '')}
            </motion.li>
          ))}
        </ul>
      )}

      {d.weather && (
        <p className="relative mt-3 flex items-center gap-3 text-[13px] text-text-muted tabular-nums">
          <span className="inline-flex items-center gap-1">
            <ThermometerSun className="size-4" aria-hidden /> {Math.round(d.weather.avgMinC)}–
            {Math.round(d.weather.avgMaxC)}°C
          </span>
          <span className="inline-flex items-center gap-1">
            <CloudSnow className="size-4" aria-hidden /> wet{' '}
            {Math.round(d.weather.wetDayShare * 100)}% of days
          </span>
        </p>
      )}

      <ul className="relative mt-3 flex flex-col gap-1.5">
        {d.highlights.map((h, i) => (
          <motion.li
            key={h}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.35 + i * 0.08, duration: 0.35, ease }}
            className="flex gap-2 text-[14px]"
          >
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
            {h}
          </motion.li>
        ))}
      </ul>

      <details className="relative mt-3 text-[12px] text-text-faint">
        <summary className="inline-flex cursor-pointer items-center gap-1">
          <Info className="size-3" aria-hidden /> How this is worked out
        </summary>
        <p className="mt-1">
          Compares interest in this place around the same dates in the past{' '}
          {d.demand?.yearsCompared ?? 2} years with its normal level, adds public holidays and
          travel festivals, and past weather. Prices are a relative level, not a quote.
        </p>
        <ul className="mt-1">
          {d.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="underline">
                {s.name}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </motion.section>
  );
}

function Meter({
  icon,
  label,
  value,
  fill,
  tone,
  delay = 0,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  fill: number;
  tone: string;
  delay?: number;
}) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[12px] text-text-muted">
        {icon} {label}
      </p>
      <p className="mt-0.5 font-serif text-[20px] leading-tight font-semibold tabular-nums">
        {value}
      </p>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-subtle"
        role="meter"
        aria-label={label}
        aria-valuenow={Math.round(fill * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <motion.div
          className={cn('h-full origin-left rounded-full', tone)}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: fill }}
          transition={{ delay: 0.15 + delay, duration: 0.9, ease }}
        />
      </div>
    </div>
  );
}

function Sparkline({ series }: { series: { label: string; value: number }[] }) {
  const w = 280,
    h = 44;
  const max = Math.max(...series.map((s) => s.value), 1.2);
  const pts = series.map(
    (s, i) => [(i / (series.length - 1)) * w, h - (s.value / max) * (h - 6) - 3] as const,
  );
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <figure className="relative mt-4">
      <figcaption className="text-[12px] text-text-muted">
        Interest over the last 12 months
      </figcaption>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="mt-1 h-11 w-full overflow-visible"
        role="img"
        aria-label="Monthly interest relative to normal"
      >
        <line
          x1={0}
          x2={w}
          y1={h - (1 / max) * (h - 6) - 3}
          y2={h - (1 / max) * (h - 6) - 3}
          className="stroke-border-strong"
          strokeDasharray="3 3"
        />
        <motion.path
          d={path}
          fill="none"
          className="stroke-accent"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease }}
        />
      </svg>
      <div className="flex justify-between text-[11px] text-text-faint">
        <span>{series[0]!.label}</span>
        <span>{series.at(-1)!.label}</span>
      </div>
    </figure>
  );
}
