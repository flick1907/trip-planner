import {
  DAY_WINDOW_MIN,
  type DayFeasibility,
  type DayRoute,
  type Destination,
  type ItineraryDay,
  type Member,
  type TripWithMembership,
} from '@rendezvous/shared';
import {
  AlertTriangle,
  Car,
  Check,
  Clock,
  Lightbulb,
  MapPin,
  Route,
  TrafficCone,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';
import { ease } from '@/components/motion';
import { ErrorState, Loading } from '@/components/ui/states';
import { useDestinations } from '@/features/destinations/api';
import { useItinerary, useItineraryLegs } from '@/features/itinerary/api';
import { MapView, type MapLine, type MapMarker } from '@/features/map/MapView';
import { useMembers } from '@/features/trips/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

// MapLibre paint needs literal colours (not CSS variables).
const DAY = ['#5f7d6b', '#c98b5e', '#4b6a88', '#9b6b9e', '#b5563f', '#3f8f8a'];
const PEOPLE = ['#d1495b', '#00798c', '#e09f3e', '#6a4c93', '#30638e', '#7d8f3c', '#c2588f'];
const dayHex = (n: number) => DAY[(n - 1) % DAY.length]!;

const km = (m: number) => {
  const k = m / 1000;
  return `${k < 100 ? k.toFixed(1) : Math.round(k).toLocaleString()} km`;
};
const dur = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
const haversineKm = (a: { latitude: number; longitude: number }, b: typeof a) => {
  const r = Math.PI / 180;
  const x =
    Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2 +
    Math.cos(a.latitude * r) *
      Math.cos(b.latitude * r) *
      Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(x));
};

type Mode = 'plan' | 'ideas';

/** Phase 6: one map for the group — everyone's ideas, each day's route, and whether the day is doable. */
export function TripMapPage() {
  const { tripId = '' } = useParams();
  const { membership: me } = useOutletContext<TripWithMembership>();
  const it = useItinerary(tripId);
  const legs = useItineraryLegs(tripId);
  const dests = useDestinations(tripId);
  const members = useMembers(tripId);
  const [mode, setMode] = useState<Mode>('plan');
  const [day, setDay] = useState<number | 'all'>('all');
  const [sel, setSel] = useState<string | null>(null);

  const ms = useMemo(() => members.data ?? [], [members.data]);
  const color = useMemo(() => {
    const ids = ms.map((m) => m.id);
    return (id: string) => PEOPLE[Math.max(0, ids.indexOf(id)) % PEOPLE.length]!;
  }, [ms]);
  const name = (id: string) =>
    id === me.id ? 'You' : (ms.find((m) => m.id === id)?.displayName ?? 'Former member');

  const days = useMemo(() => it.data?.days ?? [], [it.data]);
  const routes = useMemo(
    () => new Map((legs.data?.days ?? []).map((d) => [d.date, d])),
    [legs.data],
  );
  const shown = day === 'all' ? days : days.filter((d) => d.dayNumber === day);
  const ideas = useMemo(
    () => (dests.data ?? []).filter((d) => d.status !== 'rejected'),
    [dests.data],
  );

  const { markers, lines } = useMemo(() => {
    if (mode === 'ideas')
      return {
        lines: [] as MapLine[],
        markers: ideas.map<MapMarker>((d) => ({
          id: d.id,
          lat: d.place.latitude,
          lng: d.place.longitude,
          label: `${d.title}, suggested by ${name(d.suggestedByMemberId)}`,
          render: (s) => (
            <IdeaPin
              d={d}
              color={color(d.suggestedByMemberId)}
              initial={name(d.suggestedByMemberId)}
              selected={s}
            />
          ),
        })),
      };
    const mk: MapMarker[] = [];
    const ln: MapLine[] = [];
    for (const d of shown) {
      const stops = d.items.filter((i) => i.place);
      stops.forEach((i, n) =>
        mk.push({
          id: i.id,
          lat: i.place!.latitude,
          lng: i.place!.longitude,
          label: `Day ${d.dayNumber}, stop ${n + 1}: ${i.title}`,
          render: (s) => (
            <StopPin n={n + 1} color={dayHex(d.dayNumber)} selected={s} delay={n * 0.06} />
          ),
        }),
      );
      const r = routes.get(d.date);
      if (stops.length > 1)
        ln.push({
          id: d.date,
          color: dayHex(d.dayNumber),
          coords:
            r?.geometry ??
            stops.map((i) => [i.place!.longitude, i.place!.latitude] as [number, number]),
          dashed: !r?.geometry,
        });
    }
    return { markers: mk, lines: ln };
    // name/color are derived from members, already in deps via ms
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, shown, routes, ideas, ms, me.id]);

  if (it.isPending || dests.isPending || members.isPending) return <Loading rows={4} />;
  const err = it.error ?? dests.error ?? members.error;
  if (err) return <ErrorState error={err} retry={() => void it.refetch()} />;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
      <div className="order-2 flex min-w-0 flex-col gap-4 lg:order-1">
        <div
          role="tablist"
          aria-label="Map layer"
          className="relative grid grid-cols-2 rounded-full bg-bg-subtle p-1"
        >
          {(
            [
              ['plan', 'Day routes', Route],
              ['ideas', 'Group ideas', Lightbulb],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              role="tab"
              aria-selected={mode === k}
              onClick={() => {
                setMode(k);
                setSel(null);
              }}
              className={cn(
                'relative z-[1] inline-flex h-10 items-center justify-center gap-2 rounded-full text-[14px] font-medium transition-colors',
                mode === k ? 'text-white' : 'text-text-muted hover:text-text',
              )}
            >
              {mode === k && (
                <motion.span
                  layoutId="map-mode"
                  className="absolute inset-0 -z-[1] rounded-full bg-ink"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-4"
          >
            {mode === 'plan' ? (
              <PlanPanel
                days={days}
                routes={routes}
                day={day}
                onDay={(d) => {
                  setDay(d);
                  setSel(null);
                }}
                sel={sel}
                onSel={setSel}
                loadingLegs={legs.isPending}
                provider={legs.data?.provider ?? null}
              />
            ) : (
              <IdeasPanel
                ideas={ideas}
                members={ms}
                color={color}
                name={name}
                sel={sel}
                onSel={setSel}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="order-1 h-[52vh] overflow-hidden rounded-3xl border border-border shadow-card lg:sticky lg:top-20 lg:order-2 lg:h-[calc(100vh-7rem)]">
        <MapView
          className="h-full"
          markers={markers}
          lines={lines}
          selectedId={sel}
          onSelect={setSel}
          fitKey={`${mode}:${day}:${markers.length}`}
        />
      </div>
    </div>
  );
}

function StopPin({
  n,
  color,
  selected,
  delay,
}: {
  n: number;
  color: string;
  selected: boolean;
  delay: number;
}) {
  return (
    <motion.span
      initial={{ scale: 0, y: -14 }}
      animate={{ scale: selected ? 1.3 : 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 18, delay }}
      className="relative grid size-8 place-items-center rounded-full border-[2.5px] border-white text-[13px] font-bold text-white shadow-lg"
      style={{ background: color }}
    >
      {selected && (
        <span
          className="absolute inset-0 animate-ping rounded-full opacity-40"
          style={{ background: color }}
        />
      )}
      <span className="relative">{n}</span>
    </motion.span>
  );
}

function IdeaPin({
  d,
  color,
  initial,
  selected,
}: {
  d: Destination;
  color: string;
  initial: string;
  selected: boolean;
}) {
  return (
    <motion.span
      initial={{ scale: 0, y: -20 }}
      animate={{ scale: selected ? 1.25 : 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 16 }}
      className="relative flex flex-col items-center"
    >
      <span
        className="grid size-9 place-items-center rounded-full rounded-br-none border-[2.5px] border-white text-[13px] font-bold text-white shadow-lg"
        style={{ background: color, transform: 'rotate(45deg)' }}
      >
        <span style={{ transform: 'rotate(-45deg)' }}>{initial.slice(0, 1).toUpperCase()}</span>
      </span>
      {d.status === 'confirmed' && (
        <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-success text-white ring-2 ring-white">
          <Check className="size-2.5" strokeWidth={3} aria-hidden />
        </span>
      )}
    </motion.span>
  );
}

const LEVEL = {
  ok: {
    label: 'Doable',
    tone: 'bg-[#e9f2ec] text-[#2f5a40]',
    dot: '#5f9a76',
    note: 'Time to spare between stops.',
  },
  tight: {
    label: 'Tight day',
    tone: 'bg-[#fdf3e1] text-[#7a5a12]',
    dot: '#e0a43a',
    note: 'Little slack: one delay and you run late.',
  },
  overloaded: {
    label: 'Too much for one day',
    tone: 'bg-[#fbe9e5] text-[#8f2f1f]',
    dot: '#d9694f',
    note: 'Move a stop to another day or start earlier.',
  },
  clash: {
    label: 'Timing clash',
    tone: 'bg-[#fbe9e5] text-[#8f2f1f]',
    dot: '#d9694f',
    note: 'The drive makes you late for the next stop. Shift a start time or swap stops.',
  },
  unknown: {
    label: 'Travel time unknown',
    tone: 'bg-bg-subtle text-text-muted',
    dot: '#a8a29e',
    note: 'The router is unavailable, so drive times are left out.',
  },
} as const;

/** Over-full days and days that only clash on timing need different advice. */
const levelOf = (f: DayFeasibility): keyof typeof LEVEL =>
  f.level === 'overloaded' &&
  f.conflicts.length &&
  f.activityMin + (f.travelMin ?? 0) <= DAY_WINDOW_MIN
    ? 'clash'
    : f.level;

function PlanPanel({
  days,
  routes,
  day,
  onDay,
  sel,
  onSel,
  loadingLegs,
  provider,
}: {
  days: ItineraryDay[];
  routes: Map<string, DayRoute>;
  day: number | 'all';
  onDay: (d: number | 'all') => void;
  sel: string | null;
  onSel: (id: string) => void;
  loadingLegs: boolean;
  provider: 'osrm' | null;
}) {
  const placed = days.reduce((n, d) => n + d.items.filter((i) => i.place).length, 0);
  const current = day === 'all' ? null : days.find((d) => d.dayNumber === day);
  return (
    <>
      <div className="rv-scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {(['all', ...days.map((d) => d.dayNumber)] as const).map((d) => {
          const f = d === 'all' ? null : routes.get(days[d - 1]!.date)?.feasibility;
          const lvl = f && levelOf(f);
          return (
            <button
              key={d}
              onClick={() => onDay(d)}
              className={cn(
                'relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                day === d
                  ? 'border-ink bg-ink text-white'
                  : 'border-border bg-surface hover:border-border-strong',
              )}
            >
              {d !== 'all' && (
                <span className="size-2 rounded-full" style={{ background: dayHex(d) }} />
              )}
              {d === 'all' ? 'All days' : `Day ${d}`}
              {lvl && lvl !== 'ok' && (
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: LEVEL[lvl].dot }}
                  aria-label={LEVEL[lvl].label}
                />
              )}
            </button>
          );
        })}
      </div>

      {placed === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-border-strong p-8 text-center text-text-muted">
          <MapPin className="mx-auto size-8" aria-hidden />
          <p className="mt-2 font-medium text-text">No stops with a location yet</p>
          <p className="mt-1 text-[13px]">
            Add places to your days in the Itinerary and they’ll be routed here.
          </p>
          <Link
            to="../itinerary"
            className="mt-3 inline-block text-[13px] font-medium text-primary underline"
          >
            Open Itinerary
          </Link>
        </div>
      ) : current ? (
        <DayDetail
          d={current}
          r={routes.get(current.date)}
          loading={loadingLegs}
          sel={sel}
          onSel={onSel}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {days.map((d, i) => {
            const r = routes.get(d.date);
            const stops = d.items.filter((x) => x.place).length;
            const lvl = r && levelOf(r.feasibility);
            return (
              <motion.li
                key={d.date}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05, ease: ease.out }}
              >
                <button
                  onClick={() => onDay(d.dayNumber)}
                  className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:border-border-strong"
                >
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-xl font-serif text-[18px] text-white"
                    style={{ background: dayHex(d.dayNumber) }}
                  >
                    {d.dayNumber}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">{formatDate(d.date)}</span>
                    <span className="block text-[12.5px] text-text-muted tabular-nums">
                      {stops} {stops === 1 ? 'stop' : 'stops'}
                      {r?.totals &&
                        ` · ${km(r.totals.distanceM)} · ${dur(r.totals.durationS / 60)} driving`}
                    </span>
                  </span>
                  {lvl && stops > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11.5px] font-medium',
                        LEVEL[lvl].tone,
                      )}
                    >
                      {LEVEL[lvl].label}
                    </span>
                  )}
                </button>
              </motion.li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-2 rounded-2xl bg-bg-subtle px-3.5 py-2.5 text-[12px] text-text-muted">
        <TrafficCone className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          {provider
            ? 'Typical road distance and drive time via OSRM (OpenStreetMap).'
            : 'Travel times unavailable right now: dashed lines are straight, not roads.'}{' '}
          Live traffic isn’t connected yet, so allow extra time at rush hour.
        </span>
      </p>
    </>
  );
}

function DayDetail({
  d,
  r,
  loading,
  sel,
  onSel,
}: {
  d: ItineraryDay;
  r: DayRoute | undefined;
  loading: boolean;
  sel: string | null;
  onSel: (id: string) => void;
}) {
  const f = r?.feasibility;
  const lvl = f ? LEVEL[levelOf(f)] : null;
  const legAfter = new Map((r?.legs ?? []).map((l) => [l.fromItemId, l]));
  const conflictFor = new Map((f?.conflicts ?? []).map((c) => [c.fromItemId, c]));
  const titleOf = (id: string) => d.items.find((i) => i.id === id)?.title ?? '';
  const activity = f?.activityMin ?? 0;
  const travel = f?.travelMin ?? 0;
  const pct = (m: number) => `${Math.min(100, (m / DAY_WINDOW_MIN) * 100)}%`;
  let n = 0;
  return (
    <section
      aria-label={`Day ${d.dayNumber} route`}
      className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card"
    >
      <div className="p-5">
        <p className="text-[12px] tracking-[0.1em] text-text-muted uppercase">
          Day {d.dayNumber} · {formatDate(d.date)}
        </p>
        {loading || !f || !lvl ? (
          <div className="mt-3 h-16 animate-pulse rounded-2xl bg-bg-subtle" />
        ) : (
          <>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13.5px] font-semibold',
                  lvl.tone,
                )}
              >
                {f.level === 'ok' ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  <AlertTriangle className="size-4" aria-hidden />
                )}
                {lvl.label}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] text-text-muted">{lvl.note}</p>
            <div className="mt-4">
              <div
                className="flex h-3 overflow-hidden rounded-full bg-bg-subtle"
                role="img"
                aria-label={`${dur(activity)} of activities and ${dur(travel)} of driving in a 14-hour day`}
              >
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: pct(activity) }}
                  transition={{ duration: 0.8, ease: ease.out }}
                  style={{ background: dayHex(d.dayNumber) }}
                />
                <motion.span
                  initial={{ width: 0 }}
                  animate={{ width: pct(travel) }}
                  transition={{ duration: 0.8, delay: 0.25, ease: ease.out }}
                  className="bg-[#e0a43a]"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: dayHex(d.dayNumber) }}
                  />
                  Activities {dur(activity)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#e0a43a]" />
                  Driving {f.travelMin === null ? '—' : dur(travel)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-border-strong" />
                  Free {dur(Math.max(0, DAY_WINDOW_MIN - activity - travel))} of 14 h
                </span>
              </div>
              {f.untimedItems > 0 && (
                <p className="mt-2 text-[12px] text-text-faint">
                  {f.untimedItems} {f.untimedItems === 1 ? 'stop has' : 'stops have'} no time or
                  duration, so the day may be longer.
                </p>
              )}
            </div>
            {r?.totals && (
              <dl className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-bg-subtle px-3 py-2">
                  <dt className="text-[11px] text-text-muted uppercase">Distance</dt>
                  <dd className="font-serif text-[20px] tabular-nums">{km(r.totals.distanceM)}</dd>
                </div>
                <div className="rounded-2xl bg-bg-subtle px-3 py-2">
                  <dt className="text-[11px] text-text-muted uppercase">On the road</dt>
                  <dd className="font-serif text-[20px] tabular-nums">
                    {dur(r.totals.durationS / 60)}
                  </dd>
                </div>
              </dl>
            )}
          </>
        )}
      </div>
      <ol className="border-t border-border px-3 py-3">
        {d.items.length === 0 && (
          <li className="px-2 py-3 text-[13px] text-text-faint">Nothing planned this day.</li>
        )}
        {d.items.map((i) => {
          const stopNo = i.place ? ++n : null;
          const leg = legAfter.get(i.id);
          const late = conflictFor.get(i.id);
          return (
            <li key={i.id}>
              <button
                onClick={() => i.place && onSel(i.id)}
                disabled={!i.place}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors',
                  sel === i.id ? 'bg-bg-subtle' : 'hover:bg-bg-subtle',
                  !i.place && 'cursor-default opacity-70',
                )}
              >
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white"
                  style={{ background: i.place ? dayHex(d.dayNumber) : '#b8b2a7' }}
                >
                  {stopNo ?? '·'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{i.title}</span>
                  <span className="block truncate text-[12px] text-text-muted">
                    {i.startTime ? `${i.startTime}${i.endTime ? `–${i.endTime}` : ''}` : 'Any time'}
                    {!i.place && ' · no location, not on the map'}
                  </span>
                </span>
              </button>
              {leg && (
                <div className="my-0.5 ml-[21px] border-l-2 border-dashed border-border-strong py-1.5 pl-5">
                  <p className="flex items-center gap-1.5 text-[12.5px] text-text-muted tabular-nums">
                    <Car className="size-3.5" aria-hidden />
                    {leg.status === 'ok'
                      ? `${km(leg.distanceM!)} · ${dur(leg.durationS! / 60)}`
                      : leg.status === 'no_route'
                        ? 'No road route found'
                        : 'Drive time unavailable'}
                  </p>
                  {late && (
                    <motion.p
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="mt-1 flex items-center gap-1.5 rounded-lg bg-[#fbe9e5] px-2 py-1 text-[12px] font-medium text-[#8f2f1f]"
                    >
                      <Clock className="size-3.5" aria-hidden /> You’d reach{' '}
                      {titleOf(late.toItemId)} {dur(late.lateByMin)} late
                    </motion.p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function IdeasPanel({
  ideas,
  members,
  color,
  name,
  sel,
  onSel,
}: {
  ideas: Destination[];
  members: Member[];
  color: (id: string) => string;
  name: (id: string) => string;
  sel: string | null;
  onSel: (id: string) => void;
}) {
  const spread = useMemo(() => {
    let best: { a: Destination; b: Destination; d: number } | null = null;
    for (let i = 0; i < ideas.length; i++)
      for (let j = i + 1; j < ideas.length; j++) {
        const d = haversineKm(ideas[i]!.place, ideas[j]!.place);
        if (!best || d > best.d) best = { a: ideas[i]!, b: ideas[j]!, d };
      }
    return best;
  }, [ideas]);
  const by = members
    .map((m) => ({ m, list: ideas.filter((d) => d.suggestedByMemberId === m.id) }))
    .filter((x) => x.list.length);
  if (!ideas.length)
    return (
      <div className="rounded-3xl border-2 border-dashed border-border-strong p-8 text-center text-text-muted">
        <Lightbulb className="mx-auto size-8" aria-hidden />
        <p className="mt-2 font-medium text-text">No ideas yet</p>
        <p className="mt-1 text-[13px]">
          Suggest places in Discover. Each person’s picks get their own colour here.
        </p>
        <Link
          to="../discover"
          className="mt-3 inline-block text-[13px] font-medium text-primary underline"
        >
          Open Discover
        </Link>
      </div>
    );
  return (
    <>
      {spread && spread.d > 50 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rv-grain relative overflow-hidden rounded-3xl bg-ink p-5 text-white"
        >
          <p className="text-[12px] tracking-[0.1em] text-white/60 uppercase">
            The group is spread out
          </p>
          <p className="mt-1 font-serif text-[30px] leading-none tabular-nums">
            {Math.round(spread.d).toLocaleString()} km
          </p>
          <p className="mt-2 text-[13px] text-white/75">
            between <b className="text-white">{spread.a.title}</b> (
            {name(spread.a.suggestedByMemberId)}) and <b className="text-white">{spread.b.title}</b>{' '}
            ({name(spread.b.suggestedByMemberId)}), in a straight line. Settle it with a poll in
            Decisions.
          </p>
        </motion.div>
      )}
      <div className="flex flex-col gap-3">
        {by.map(({ m, list }, gi) => (
          <motion.section
            key={m.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: gi * 0.07 }}
            className="rounded-3xl border border-border bg-surface p-4 shadow-card"
          >
            <h3 className="flex items-center gap-2 text-[14px] font-semibold">
              <span
                className="grid size-7 place-items-center rounded-full text-[12px] font-bold text-white"
                style={{ background: color(m.id) }}
              >
                {name(m.id).slice(0, 1).toUpperCase()}
              </span>
              {name(m.id)}{' '}
              <span className="font-normal text-text-muted">
                · {list.length} {list.length === 1 ? 'idea' : 'ideas'}
              </span>
            </h3>
            <ul className="mt-2 flex flex-col">
              {list.map((d) => (
                <li key={d.id}>
                  <button
                    onClick={() => onSel(d.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[13.5px] transition-colors',
                      sel === d.id ? 'bg-bg-subtle' : 'hover:bg-bg-subtle',
                    )}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: color(m.id) }}
                    />
                    <span className="min-w-0 flex-1 truncate">{d.title}</span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] capitalize',
                        d.status === 'confirmed'
                          ? 'bg-[#e9f2ec] text-[#2f5a40]'
                          : 'bg-bg-subtle text-text-muted',
                      )}
                    >
                      {d.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.section>
        ))}
      </div>
    </>
  );
}
