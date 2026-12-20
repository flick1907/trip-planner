import {
  currencyExponent,
  formatMinor,
  parseMoneyInput,
  type RouteOrder,
  type RoutePlan,
} from '@rendezvous/shared';
import {
  AlertTriangle,
  Car,
  Home,
  MapPin,
  Pencil,
  Plane,
  Route,
  Sparkles,
  TrainFront,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { ease, NumberTicker } from '@/components/motion';
import { Gauge } from '@/components/viz';
import { PlaceSearch } from '@/features/destinations/PlaceSearch';
import { cn } from '@/lib/utils';
import { useMyPlan, useRoutePlan, useSaveMyPlan } from './api';

const legColor = (h: number) => (h > 7 ? '#d9694f' : h > 3.5 ? '#d9a23f' : '#5f9a76');
const PACE = {
  relaxed: { color: '#5f9a76', text: 'Relaxed' },
  balanced: { color: '#d9a23f', text: 'Balanced' },
  hectic: { color: '#d9694f', text: 'Hectic' },
} as const;

/**
 * "Your route" (D-031): where you start, the group's places in the best order, how much driving that is
 * per day, and your budget. Road numbers come from OSRM; fares stay empty until a fare provider is connected.
 */
export function RoutePlanCard({
  tripId,
  currency,
  stamp,
}: {
  tripId: string;
  currency: string;
  stamp: string;
}) {
  const mine = useMyPlan(tripId);
  const route = useRoutePlan(tripId, stamp);
  const [editing, setEditing] = useState<null | 'origin' | 'budget'>(null);
  const [view, setView] = useState<'best' | 'added'>('best');
  const r = route.data;
  const order: RouteOrder | null = r ? (view === 'best' && r.optimized) || r.asAdded : null;

  return (
    <section
      aria-labelledby="route-h"
      className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id="route-h" className="flex items-center gap-2 font-serif text-[20px]">
          <Route className="size-5 text-accent" aria-hidden /> Your route
        </h2>
        <div className="flex flex-wrap gap-2">
          <SettingPill
            icon={<Home className="size-3.5" />}
            text={mine.data?.origin ? `From ${mine.data.origin.name}` : 'Set where you start'}
            empty={!mine.data?.origin}
            onClick={() => setEditing(editing === 'origin' ? null : 'origin')}
          />
          <SettingPill
            icon={<Wallet className="size-3.5" />}
            text={
              mine.data
                ? `Budget ${formatMinor(mine.data.maxTotalMinor, currency)}`
                : 'Set your budget'
            }
            empty={!mine.data}
            onClick={() => setEditing(editing === 'budget' ? null : 'budget')}
          />
        </div>
      </header>

      <AnimatePresence initial={false}>
        {editing && (
          <motion.div
            key={editing}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: ease.out }}
            className="overflow-hidden border-b border-border bg-bg-subtle"
          >
            <div className="p-5">
              {editing === 'origin' ? (
                <OriginEditor tripId={tripId} onDone={() => setEditing(null)} />
              ) : (
                <BudgetEditor tripId={tripId} currency={currency} onDone={() => setEditing(null)} />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!r || !order ? (
        <p className="flex items-center gap-2 px-5 py-6 text-[14px] text-text-muted">
          <MapPin className="size-4" aria-hidden />
          {route.isPending
            ? 'Working out distances…'
            : 'Add at least two places (or one place and where you start) to see your route.'}
        </p>
      ) : (
        <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="min-w-0">
            {r.optimized && (
              <div
                role="tablist"
                aria-label="Route order"
                className="mb-4 inline-flex rounded-full bg-bg-subtle p-1"
              >
                {(['best', 'added'] as const).map((v) => (
                  <button
                    key={v}
                    role="tab"
                    aria-selected={view === v}
                    onClick={() => setView(v)}
                    className="relative h-8 rounded-full px-3.5 text-[13px] font-medium"
                  >
                    {view === v && (
                      <motion.span
                        layoutId={`route-tab-${tripId}`}
                        className="absolute inset-0 rounded-full bg-ink"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                      />
                    )}
                    <span className={cn('relative', view === v ? 'text-white' : 'text-text-muted')}>
                      {v === 'best' ? 'Best order' : 'As added'}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <AnimatePresence>
              {r.optimized && view === 'best' && (
                <motion.p
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mb-4 flex items-center gap-2 rounded-xl bg-[#e9f2ec] px-3 py-2 text-[13px] text-[#2f5a40]"
                >
                  <Sparkles className="size-4 shrink-0" aria-hidden />
                  Saves{' '}
                  <NumberTicker
                    value={r.optimized.savesHours}
                    format={(n) => n.toFixed(1)}
                    className="font-semibold"
                  />{' '}
                  h and <NumberTicker value={r.optimized.savesKm} className="font-semibold" /> km of
                  driving
                </motion.p>
              )}
            </AnimatePresence>
            <Timeline order={order} roundTrip={!!r.origin} />
            <p className="mt-3 text-[11px] text-text-faint">
              {r.source === 'osrm'
                ? 'Road distances and drive times: OpenStreetMap (OSRM).'
                : 'Routing unavailable — straight-line estimate × 1.35.'}{' '}
              Calculated, not a booking.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {r.pace && <PaceTile pace={r.pace} />}
            {r.getThere && <GetThereTile r={r} />}
            {r.budget && <BudgetTile budget={r.budget} currency={currency} />}
          </div>
        </div>
      )}
    </section>
  );
}

function SettingPill({
  icon,
  text,
  empty,
  onClick,
}: {
  icon: React.ReactNode;
  text: string;
  empty: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors',
        empty
          ? 'border border-dashed border-accent text-accent hover:bg-accent-soft'
          : 'bg-bg-subtle hover:bg-border',
      )}
    >
      {icon}
      {text}
      <Pencil className="size-3 opacity-50" aria-hidden />
    </motion.button>
  );
}

function Timeline({ order, roundTrip }: { order: RouteOrder; roundTrip: boolean }) {
  const nodes = roundTrip
    ? [...order.stops, { ...order.stops[0]!, id: 'origin-return' }]
    : order.stops;
  return (
    <LayoutGroup>
      <ol className="relative">
        {nodes.map((s, i) => {
          const leg = order.legs[i];
          const home = s.id.startsWith('origin');
          return (
            <motion.li
              key={s.id}
              layout
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="relative pl-9"
            >
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: i * 0.08, type: 'spring', stiffness: 500, damping: 20 }}
                className={cn(
                  'absolute top-0.5 left-0 grid size-6 place-items-center rounded-full text-[11px] font-semibold text-white ring-4 ring-surface',
                  home ? 'bg-ink' : 'bg-primary',
                )}
              >
                {home ? <Home className="size-3" aria-hidden /> : i}
              </motion.span>
              <p className="text-[14.5px] font-semibold">
                {s.name}
                {home && (
                  <span className="ml-1.5 text-[12px] font-normal text-text-muted">
                    {i === 0 ? 'start' : 'back home'}
                  </span>
                )}
              </p>
              {leg && i < nodes.length - 1 && (
                <div className="relative pt-1 pb-4">
                  <motion.span
                    aria-hidden
                    className="absolute top-0 bottom-0 -left-[24px] w-[3px] origin-top rounded-full"
                    style={{ background: legColor(leg.driveHours) }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ delay: 0.1 + i * 0.08, duration: 0.5, ease: ease.out }}
                  />
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-subtle px-2.5 py-0.5 text-[12px] text-text-muted tabular-nums">
                    <Car
                      className="size-3.5"
                      style={{ color: legColor(leg.driveHours) }}
                      aria-hidden
                    />
                    {Math.round(leg.distanceKm).toLocaleString()} km · {leg.driveHours} h
                  </span>
                </div>
              )}
            </motion.li>
          );
        })}
      </ol>
    </LayoutGroup>
  );
}

function PaceTile({ pace }: { pace: NonNullable<RoutePlan['pace']> }) {
  const p = PACE[pace.level];
  return (
    <div className="rounded-2xl bg-ink p-4 text-white">
      <div className="grid grid-cols-[110px_1fr] items-center gap-3">
        <Gauge
          label="Pace"
          value={Math.min(1, pace.driveHoursPerDay / 6)}
          color={p.color}
          big={p.text}
        />
        <div className="text-[13px] text-white/75">
          <p>
            <span className="font-serif text-[22px] text-white tabular-nums">
              {pace.driveHoursPerDay} h
            </span>{' '}
            driving a day between your stops
          </p>
          <p className="mt-1">
            {pace.stops} stop{pace.stops === 1 ? '' : 's'} in {pace.days} days · ~
            {pace.nightsPerStop} nights each
          </p>
        </div>
      </div>
      {pace.longLegs.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-white/10 px-3 py-2 text-[12.5px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#e8b04a]" aria-hidden />
          {pace.longLegs.length} drive{pace.longLegs.length === 1 ? ' is' : 's are'} over 7 h — plan
          a stopover or a rest day.
        </p>
      )}
      {pace.nightsPerStop > 0 && pace.nightsPerStop < 1.5 && (
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-white/10 px-3 py-2 text-[12.5px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#e8b04a]" aria-hidden />
          Under 1.5 nights per place: consider dropping one to enjoy the rest.
        </p>
      )}
    </div>
  );
}

function GetThereTile({ r }: { r: RoutePlan }) {
  const g = r.getThere!;
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-[11px] font-medium tracking-[0.08em] text-text-muted uppercase">
        Getting there & back
      </p>
      <p className="mt-1 text-[14px]">
        From <b>{r.origin?.name}</b>:{' '}
        <span className="tabular-nums">
          {Math.round(g.totalKm).toLocaleString()} km · {g.totalDriveHours} h by road
        </span>{' '}
        (round trip)
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-bg-subtle px-3 py-2 text-[12.5px] text-text-muted">
        <TrainFront className="size-4" aria-hidden />
        <Plane className="size-4" aria-hidden />
        Live train & flight fares aren’t connected yet, so no fare is shown rather than a guess.
      </div>
    </div>
  );
}

function BudgetTile({
  budget,
  currency,
}: {
  budget: NonNullable<RoutePlan['budget']>;
  currency: string;
}) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-[11px] font-medium tracking-[0.08em] text-text-muted uppercase">
        Your budget
      </p>
      <p className="mt-1 font-serif text-[26px] leading-none">
        {formatMinor(budget.totalMinor, currency)}
      </p>
      <p className="mt-1 text-[13px] text-text-muted">
        ≈ {formatMinor(budget.perDayMinor, currency)} a day for everything. Whether it covers travel
        is shown once fares are connected.
      </p>
    </div>
  );
}

function OriginEditor({ tripId, onDone }: { tripId: string; onDone: () => void }) {
  const mine = useMyPlan(tripId);
  const save = useSaveMyPlan(tripId);
  return (
    <div className="flex flex-col gap-2">
      <PlaceSearch
        label="Where do you start from?"
        placeholder="Your city, e.g. Mumbai"
        onPick={(p) =>
          save.mutate(
            {
              maxTotalMinor: mine.data?.maxTotalMinor ?? 0,
              origin: { name: p.name, latitude: p.latitude, longitude: p.longitude },
            },
            { onSuccess: onDone },
          )
        }
      />
      {save.error && <p className="text-[13px] text-danger">{save.error.message}</p>}
      <p className="text-[12px] text-text-muted">
        Only you see this. It’s used for distances from home.
      </p>
    </div>
  );
}

function BudgetEditor({
  tripId,
  currency,
  onDone,
}: {
  tripId: string;
  currency: string;
  onDone: () => void;
}) {
  const mine = useMyPlan(tripId);
  const save = useSaveMyPlan(tripId);
  const [text, setText] = useState(
    mine.data ? String(mine.data.maxTotalMinor / 10 ** currencyExponent(currency)) : '',
  );
  const minor = text.trim() ? parseMoneyInput(text, currency) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (minor === null) return;
    save.mutate({ maxTotalMinor: minor }, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        My total budget for this trip ({currency})
        <input
          inputMode="decimal"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="40000"
          className="h-10 w-48 rounded-md border border-border-strong bg-surface px-3 text-[15px] tabular-nums"
        />
      </label>
      <button
        type="submit"
        disabled={minor === null || save.isPending}
        className="h-10 rounded-full bg-ink px-5 text-[14px] font-medium text-white disabled:opacity-50"
      >
        Save
      </button>
      {text.trim() && minor === null && (
        <p className="w-full text-[13px] text-danger">Enter an amount like 40000</p>
      )}
      {save.error && <p className="w-full text-[13px] text-danger">{save.error.message}</p>}
      <p className="w-full text-[12px] text-text-muted">
        Only you see your budget. Travel, stay, food — everything.
      </p>
    </form>
  );
}
