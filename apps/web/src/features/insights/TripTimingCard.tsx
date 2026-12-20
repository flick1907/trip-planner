import type { CrowdLevel, PlaceInsights } from '@rendezvous/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CalendarDays,
  CloudRain,
  Compass,
  Info,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ease } from '@/components/motion';
import { Skeleton } from '@/components/ui/states';
import { DemandChart, Gauge, monthName } from '@/components/viz';
import { useOffbeat } from '@/features/plan/api';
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

const CROWD: Record<CrowdLevel, { label: string; fill: number; color: string }> = {
  low: { label: 'Quiet', fill: 0.22, color: '#8fbf9f' },
  normal: { label: 'Typical', fill: 0.45, color: '#f3d7c2' },
  high: { label: 'Busy', fill: 0.72, color: '#e8b04a' },
  peak: { label: 'Peak', fill: 0.95, color: '#e8806a' },
};
const PRICE_COLOR = {
  below: '#8fbf9f',
  typical: '#f3d7c2',
  above: '#e8b04a',
  peak: '#e8806a',
} as const;

/**
 * Place story (D-026/D-031): photo, live crowd/price/weather gauges, a year of demand with your dates
 * marked, and quieter spots nearby. Every number is calculated from public data and labelled so.
 */
export function TripTimingCard(props: Props) {
  const q = usePlaceInsights(props);
  if (q.isPending)
    return (
      <div
        className={cn('overflow-hidden rounded-3xl bg-ink text-white', props.className)}
        aria-busy
      >
        <div className="rv-shimmer h-44 bg-white/5" />
        <div className="p-5">
          <p className="mb-3 flex items-center gap-2 text-[13px] text-white/70">
            <Sparkles className="size-4 animate-pulse text-[#f3d7c2]" aria-hidden /> Reading two
            years of traffic, holidays and weather for {props.name}…
          </p>
          <Skeleton className="h-16 opacity-20" />
        </div>
      </div>
    );
  if (q.error || !q.data) return null; // insights are optional; never block suggesting
  const d = q.data;
  const crowd = CROWD[d.crowd.level];
  const tripMonth = props.startDate.slice(0, 7).slice(5);
  const nights = d.window.nights;

  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: ease.out }}
      aria-label={`${props.name}: timing, crowds and nearby spots`}
      className={cn(
        'rv-grain overflow-hidden rounded-3xl bg-ink text-white shadow-lift',
        props.className,
      )}
    >
      {/* Hero */}
      <div className="relative h-48 overflow-hidden">
        {d.image ? (
          <motion.img
            src={d.image.url}
            alt=""
            className="absolute inset-0 size-full object-cover"
            initial={{ scale: 1.18 }}
            animate={{ scale: 1.02 }}
            transition={{ duration: 9, ease: 'easeOut' }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#2f4a3c] to-[#4b6a88]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
          <span className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] backdrop-blur">
            Estimate · from public data
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-2.5 py-1 text-[11px] backdrop-blur">
            <span className="relative flex size-2">
              <span
                className="absolute inline-flex size-full animate-ping rounded-full opacity-70"
                style={{ background: crowd.color }}
              />
              <span
                className="relative inline-flex size-2 rounded-full"
                style={{ background: crowd.color }}
              />
            </span>
            {crowd.label} crowds
          </span>
        </div>
        <div className="absolute inset-x-5 bottom-3">
          <motion.h3
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5, ease: ease.out }}
            className="font-serif text-[30px] leading-none"
          >
            {props.name}
          </motion.h3>
          <p className="mt-1.5 text-[12px] text-white/70 tabular-nums">
            {formatDate(props.startDate)} → {formatDate(props.endDate)} · {nights} night
            {nights === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-5 p-5">
        {/* Gauges */}
        <div className="grid grid-cols-3 gap-2">
          <Gauge label="Crowds" value={crowd.fill} color={crowd.color} big={crowd.label} />
          <Gauge
            label="Stay prices"
            value={Math.min((d.price.low + d.price.high) / 2 / 2.2, 1)}
            color={PRICE_COLOR[d.price.level]}
            big={d.price.level === 'typical' ? '1×' : `${d.price.low}–${d.price.high}×`}
            sub="vs a normal week"
            delay={0.1}
          />
          {d.weather ? (
            <Gauge
              label="Weather"
              value={Math.min(1, Math.max(0, (d.weather.avgMaxC + 5) / 40))}
              color={
                d.weather.avgMaxC < 12 ? '#9cc3e6' : d.weather.avgMaxC > 32 ? '#e8806a' : '#f3d7c2'
              }
              big={`${Math.round(d.weather.avgMinC)}–${Math.round(d.weather.avgMaxC)}°`}
              sub={`${d.weather.yearsCompared}-yr average`}
              delay={0.2}
            />
          ) : (
            <div />
          )}
        </div>

        {d.weather && (d.weather.wetDayShare > 0.05 || d.weather.snowDayShare > 0.02) && (
          <div className="flex flex-wrap gap-2 text-[12px]">
            {d.weather.wetDayShare > 0.05 && (
              <Chip
                icon={<CloudRain className="size-3.5" />}
                text={`Rain on ${Math.round(d.weather.wetDayShare * 100)}% of days`}
                i={0}
              />
            )}
            {d.weather.snowDayShare > 0.02 && (
              <Chip
                icon={<Snowflake className="size-3.5" />}
                text={`Snow on ${Math.round(d.weather.snowDayShare * 100)}% of days`}
                i={1}
              />
            )}
          </div>
        )}

        {d.demand && d.demand.series.length > 2 && (
          <DemandChart
            caption={`How busy it gets · ${d.demand.index}× normal around your dates`}
            points={d.demand.series.map((s) => ({
              label: monthName(Number(s.label.slice(5)) - 1),
              value: s.value,
            }))}
            highlight={(i) => d.demand!.series[i]!.label.slice(5) === tripMonth}
          />
        )}

        {d.holidays && d.holidays.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Holidays in your dates">
            {d.holidays.slice(0, 5).map((h, i) => (
              <Chip
                key={h.name + h.date}
                icon={<CalendarDays className="size-3.5" />}
                text={`${h.name} · ${formatDate(h.date).replace(/ \d{4}$/, '')}`}
                i={i}
                strong={h.major}
              />
            ))}
          </ul>
        )}

        <Offbeat name={props.name} lat={props.lat} lng={props.lng} />

        <details className="text-[11.5px] text-white/50">
          <summary className="inline-flex cursor-pointer items-center gap-1">
            <Info className="size-3" aria-hidden /> How this is worked out
          </summary>
          <p className="mt-1">
            Interest in this place around the same dates in the past {d.demand?.yearsCompared ?? 2}{' '}
            years vs its normal level, public holidays, travel festivals and past weather. Prices
            are a relative level, never a quote.
          </p>
          <ul className="mt-1">
            {d.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer" className="underline">
                  {s.name}
                </a>
              </li>
            ))}
            {d.image && (
              <li>
                <a href={d.image.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                  Photo: Wikipedia / Wikimedia Commons
                </a>
              </li>
            )}
          </ul>
        </details>
      </div>
    </motion.section>
  );
}

function Chip({
  icon,
  text,
  i,
  strong,
}: {
  icon: React.ReactNode;
  text: string;
  i: number;
  strong?: boolean;
}) {
  return (
    <motion.li
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 0.5 + i * 0.06, type: 'spring', stiffness: 420, damping: 24 }}
      className={cn(
        'inline-flex list-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px]',
        strong ? 'bg-[#f3d7c2] text-ink' : 'bg-white/10 text-white/85',
      )}
    >
      {icon}
      {text}
    </motion.li>
  );
}

/** Quieter notable places within 10 km (D-031). Hidden when there's nothing that passes the thresholds. */
function Offbeat({ name, lat, lng }: { name: string; lat: number; lng: number }) {
  const q = useOffbeat(name, lat, lng);
  const spots = q.data?.spots ?? [];
  if (!spots.length) return null;
  return (
    <section aria-label={`Offbeat spots near ${name}`}>
      <div className="mb-2 flex items-end justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
          <Compass className="size-4 text-[#f3d7c2]" aria-hidden /> Away from the crowds
        </h4>
        {q.data?.leader && (
          <span className="truncate text-[11px] text-white/50">vs {q.data.leader.title}</span>
        )}
      </div>
      <ul className="rv-scrollbar-none -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
        {spots.map((s, i) => (
          <motion.li
            key={s.title}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 + i * 0.07, duration: 0.45, ease: ease.out }}
            className="w-[168px] shrink-0 snap-start"
          >
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="group relative block h-[200px] overflow-hidden rounded-2xl bg-white/5"
            >
              {s.image ? (
                <img
                  src={s.image}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-110"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#3a4230] to-[#2c3e50]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <span className="absolute top-2 right-2 rounded-full bg-black/45 px-2 py-0.5 text-[10.5px] tabular-nums backdrop-blur">
                {s.distanceKm} km
              </span>
              <div className="absolute inset-x-2.5 bottom-2.5">
                <p className="line-clamp-2 text-[13.5px] leading-tight font-semibold">{s.title}</p>
                {s.description && (
                  <p className="mt-0.5 truncate text-[11px] text-white/65">{s.description}</p>
                )}
                {/* Quiet meter: share of the area's most-visited place */}
                <div
                  className="mt-1.5 flex items-center gap-1.5"
                  title={`${Math.round(s.shareOfLeader * 100)}% of the readers of the busiest spot`}
                >
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                    <motion.span
                      className="block h-full rounded-full bg-[#8fbf9f]"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(8, (1 - s.shareOfLeader / 0.25) * 100)}%` }}
                      transition={{ delay: 0.6 + i * 0.07, duration: 0.8, ease: ease.out }}
                    />
                  </span>
                  <span className="text-[10px] text-white/60">quiet</span>
                </div>
              </div>
              <ArrowUpRight
                className="absolute top-2 left-2 size-4 opacity-0 transition-opacity group-hover:opacity-80"
                aria-hidden
              />
            </a>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
