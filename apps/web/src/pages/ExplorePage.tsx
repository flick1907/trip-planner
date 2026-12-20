import {
  addDays,
  planningToday,
  recommendationVibe,
  type RecommendationVibe,
} from '@rendezvous/shared';
import { ArrowRight, CalendarRange, Compass } from 'lucide-react';
import { motion } from 'motion/react';
import { Link, useSearchParams } from 'react-router';
import { Magnetic, Shimmer, Stagger, WordReveal, ease } from '@/components/motion';
import { AiBrief } from '@/features/recommendations/AiBrief';
import { useBrief, useRecommendations } from '@/features/recommendations/api';
import { PlaceCard } from '@/features/recommendations/PlaceCard';
import { VibePicker } from '@/features/recommendations/VibePicker';
import { formatRange } from '@/lib/format';

const dateInput =
  'h-11 rounded-xl border border-white/15 bg-white/10 px-3 text-white [color-scheme:dark] focus:border-white/50';

/** India-first, date-driven inspiration (D-029). State lives in the URL so searches are shareable. */
export function ExplorePage() {
  const today = planningToday();
  const [params, setParams] = useSearchParams();
  const startDate = params.get('start') ?? addDays(today, 14);
  const endDate = params.get('end') ?? addDays(startDate, 5);
  const vibes = (params.get('vibes') ?? '')
    .split(',')
    .filter((v): v is RecommendationVibe => recommendationVibe.safeParse(v).success);
  const set = (patch: Record<string, string>) =>
    setParams(
      { start: startDate, end: endDate, vibes: vibes.join(','), ...patch },
      { replace: true },
    );
  const valid = startDate >= today && endDate > startDate;

  const recs = useRecommendations({ startDate, endDate, vibes, limit: 13 }); // feature tile fills 4 cells → 16 = 4 full rows;
  const brief = useBrief({ startDate, endDate, vibes }, valid);
  const places = recs.data?.places ?? [];
  const names = new Map(places.map((p) => [p.id, p.name]));
  const why = new Map((brief.data?.picks ?? []).map((p) => [p.id, p.why]));

  return (
    <div className="flex flex-col gap-8">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: ease.out }}
        className="rv-grain relative overflow-hidden rounded-3xl bg-ink px-6 py-10 text-white sm:px-10 sm:py-14"
      >
        <img
          src="/images/landing/mountain-dusk-1600.webp"
          alt=""
          className="absolute inset-0 size-full object-cover opacity-35"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/30"
        />
        <div className="relative max-w-[640px]">
          <p className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.1em] text-[#f3d7c2] uppercase">
            <Compass className="size-4" aria-hidden /> Explore India
          </p>
          <h1 className="mt-3 font-serif text-[38px] leading-[1.05] tracking-tight sm:text-[56px]">
            <WordReveal text="Where should the group go?" />
          </h1>
          <p className="mt-4 text-[16px] text-white/75">
            Pick your dates and the kind of trip you want. We read two years of seasonal interest,
            past weather and festivals to rank 40 Indian destinations for exactly those days.
          </p>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[12px] text-white/70">
              From
              <input
                type="date"
                className={dateInput}
                min={today}
                value={startDate}
                onChange={(e) =>
                  set({
                    start: e.target.value,
                    end: e.target.value >= endDate ? addDays(e.target.value, 3) : endDate,
                  })
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-white/70">
              To
              <input
                type="date"
                className={dateInput}
                min={addDays(startDate, 1)}
                value={endDate}
                onChange={(e) => set({ end: e.target.value })}
              />
            </label>
            <p className="flex h-11 items-center gap-2 text-[13px] text-white/70">
              <CalendarRange className="size-4" aria-hidden />{' '}
              {valid ? formatRange(startDate, endDate) : 'Pick future dates, end after start'}
            </p>
          </div>
          <div className="mt-5">
            <VibePicker tone="dark" value={vibes} onChange={(v) => set({ vibes: v.join(',') })} />
          </div>
        </div>
      </motion.section>

      {valid && <AiBrief brief={brief.data} loading={brief.isPending} names={names} />}

      {recs.data?.holidays && recs.data.holidays.length > 0 && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-wrap items-center gap-2 text-[14px] text-text-muted"
        >
          <span className="font-medium text-text">In your dates:</span>
          {recs.data.holidays.map((h) => (
            <span
              key={h.name + h.date}
              className={
                h.major
                  ? 'rounded-full bg-accent-soft px-2.5 py-0.5 text-text'
                  : 'rounded-full bg-bg-subtle px-2.5 py-0.5'
              }
            >
              {h.name}
            </span>
          ))}
        </motion.p>
      )}

      {!valid ? null : recs.isPending ? (
        <div className="grid auto-rows-[300px] gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Shimmer className="sm:col-span-2 sm:row-span-2" />
          {Array.from({ length: 6 }, (_, i) => (
            <Shimmer key={i} />
          ))}
        </div>
      ) : recs.error ? (
        <p className="rounded-xl border border-border bg-surface p-6 text-text-muted">
          Recommendations are unavailable right now. Try again in a minute.
        </p>
      ) : (
        <Stagger
          key={`${startDate}${endDate}${vibes.join()}`}
          gap={0.06}
          className="grid auto-rows-[minmax(300px,auto)] gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {places.map((p, i) => (
            <PlaceCard
              key={p.id}
              place={p}
              month={Number(startDate.slice(5, 7)) - 1}
              size={i === 0 ? 'feature' : 'default'}
              aiWhy={why.get(p.id)}
              action={
                <Magnetic>
                  <Link
                    to={`/trips/new?${new URLSearchParams({ name: `${p.name} trip`, start: startDate, end: endDate })}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 whitespace-nowrap text-[13px] font-semibold text-ink transition-colors hover:bg-[#f3d7c2]"
                  >
                    Plan trip <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </Magnetic>
              }
            />
          ))}
        </Stagger>
      )}
      <p className="text-[12px] text-text-faint">
        Scores are calculated estimates from Wikipedia page-view seasonality, Open-Meteo historical
        weather and Calendarific holidays. Photos via Wikipedia/Wikimedia Commons. Not bookings or
        price quotes.
      </p>
    </div>
  );
}
