import type { RecommendedPlace } from '@rendezvous/shared';
import { ArrowUpRight, CloudRain, MountainSnow, Thermometer, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { ScoreRing, TiltCard, ease, fadeUp } from '@/components/motion';
import { DemandChart, monthName } from '@/components/viz';
import { cn } from '@/lib/utils';

const SEASON_TONE: Record<string, string> = {
  peak: 'bg-[#f3d7c2] text-[#6b3a17]',
  'in season': 'bg-[#dbe8df] text-[#2c4a39]',
  shoulder: 'bg-white/85 text-ink',
  'off-season': 'bg-white/70 text-ink',
};
const CROWD: Record<string, string> = {
  low: 'Quiet',
  normal: 'Typical crowds',
  high: 'Busy',
  peak: 'Very busy',
};

/**
 * Photo-led recommendation card. Hover/focus reveals the "why"; the whole card stays keyboard-reachable.
 * `size="feature"` is the large bento tile.
 */
export function PlaceCard({
  place,
  size = 'default',
  action,
  aiWhy,
  month,
}: {
  place: RecommendedPlace;
  size?: 'feature' | 'default' | 'compact';
  action?: ReactNode;
  aiWhy?: string;
  /** Trip start month (0–11), marked on the demand chart. */
  month?: number;
}) {
  const [open, setOpen] = useState(false);
  const w = place.weather;
  return (
    <motion.article
      variants={fadeUp}
      className={cn('group h-full', size === 'feature' && 'sm:col-span-2 sm:row-span-2')}
    >
      <TiltCard
        max={size === 'compact' ? 4 : 6}
        tabIndex={0}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onHoverStart={() => setOpen(true)}
        onHoverEnd={() => setOpen(false)}
        aria-label={`${place.name}, ${place.state}. Match ${place.score} of 100.`}
        className={cn(
          'relative h-full overflow-hidden rounded-2xl bg-ink text-white shadow-card outline-none transition-shadow duration-300 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-accent',
          size === 'feature'
            ? 'min-h-[420px] sm:min-h-[520px]'
            : size === 'compact'
              ? 'min-h-[220px]'
              : 'min-h-[300px]',
        )}
      >
        {place.image ? (
          <motion.img
            src={place.image.url}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
            animate={{ scale: open ? 1.08 : 1.02 }}
            transition={{ duration: 1.2, ease: ease.out }}
          />
        ) : (
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-br from-ink-soft via-[#355246] to-[#7a5a40]"
          />
        )}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10"
        />

        <div className="relative z-[1] flex h-full flex-col justify-between p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {place.season && (
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase',
                    SEASON_TONE[place.season.label],
                  )}
                >
                  {place.season.label}
                </span>
              )}
              <span className="rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm">
                {place.state}
              </span>
            </div>
            <ScoreRing
              value={place.score}
              size={size === 'compact' ? 38 : 46}
              className="rounded-full bg-black/40 text-white backdrop-blur-sm"
              tone="#f3d7c2"
              label={`Match ${place.score} of 100`}
            />
          </div>

          <div>
            <h3
              className={cn(
                'font-serif leading-[1.05] font-semibold tracking-tight',
                size === 'feature'
                  ? 'text-[40px] sm:text-[52px]'
                  : size === 'compact'
                    ? 'text-[24px]'
                    : 'text-[30px]',
              )}
            >
              {place.name}
            </h3>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-white/85">
              {w && (
                <li className="inline-flex items-center gap-1">
                  <Thermometer className="size-3.5" aria-hidden /> {Math.round(w.avgMinC)}–
                  {Math.round(w.avgMaxC)}°C
                </li>
              )}
              {w && w.snowDayShare >= 0.1 && (
                <li className="inline-flex items-center gap-1">
                  <MountainSnow className="size-3.5" aria-hidden /> snow{' '}
                  {Math.round(w.snowDayShare * 100)}%
                </li>
              )}
              {w && w.snowDayShare < 0.1 && w.wetDayShare >= 0.3 && (
                <li className="inline-flex items-center gap-1">
                  <CloudRain className="size-3.5" aria-hidden /> wet{' '}
                  {Math.round(w.wetDayShare * 100)}%
                </li>
              )}
              <li className="inline-flex items-center gap-1">
                <Users className="size-3.5" aria-hidden /> {CROWD[place.crowd]}
              </li>
              <li className="tabular-nums">
                stays ~{place.price.low}–{place.price.high}×
              </li>
            </ul>

            <AnimatePresence initial={false}>
              {(open || size === 'feature') && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.35, ease: ease.out }}
                  className="overflow-hidden"
                >
                  {aiWhy && (
                    <p className="mt-3 rounded-lg bg-white/12 px-3 py-2 text-[13px] leading-snug backdrop-blur-sm">
                      ✦ {aiWhy}
                    </p>
                  )}
                  {size !== 'compact' && place.blurb && size === 'feature' && (
                    <p className="mt-3 line-clamp-3 max-w-[560px] text-[14px] text-white/80">
                      {place.blurb}
                    </p>
                  )}
                  {place.trend && (
                    <div className="mt-3 max-w-[340px] text-white">
                      <DemandChart
                        caption="Visitors by month · real Wikipedia traffic"
                        height={size === 'feature' ? 56 : size === 'compact' ? 30 : 40}
                        points={place.trend.map((v, m) => ({ label: monthName(m), value: v }))}
                        highlight={(m) => m === month}
                      />
                    </div>
                  )}
                  <ul className="mt-2 space-y-0.5 text-[12.5px] text-white/85">
                    {place.reasons.slice(0, size === 'compact' ? 1 : 3).map((r) => (
                      <li key={r}>· {r}</li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-[10.5px] text-white/55">
                    Based on {place.evidence.viewDays} days of visitor interest and{' '}
                    {place.evidence.weatherDays} days of weather from past years
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-3 flex items-center justify-between gap-2">
              {action}
              {place.image && (
                <a
                  href={place.image.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Photo source: Wikipedia article on ${place.name}`}
                  title="Photo · Wikipedia / Wikimedia Commons"
                  className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full p-1 text-[10.5px] whitespace-nowrap text-white/60 hover:text-white"
                  onClick={(e) => e.stopPropagation()}
                >
                  {size === 'feature' && 'Photo · Wikipedia'}{' '}
                  <ArrowUpRight className="size-3" aria-hidden />
                </a>
              )}
            </div>
          </div>
        </div>
      </TiltCard>
    </motion.article>
  );
}
