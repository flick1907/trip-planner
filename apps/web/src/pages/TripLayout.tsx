import { Users } from 'lucide-react';
import { motion } from 'motion/react';
import { NavLink, Outlet, useLocation, useParams } from 'react-router';
import { ErrorState, Loading } from '@/components/ui/states';
import { AskAiDock } from '@/features/assistant/AskAiDock';
import { LiveFeed, LivePresence } from '@/features/live/Live';
import { useTripLive } from '@/features/live/useTripLive';
import { useMembers, useTrip } from '@/features/trips/api';
import { ApiError } from '@/lib/api';
import { formatRange } from '@/lib/format';
import { countdown, tone } from '@/lib/trip-look';
import { cn } from '@/lib/utils';

// Only tabs whose features exist are shown; the rest arrive with their phases.
const tabs = [
  { to: 'overview', label: 'Overview' },
  { to: 'discover', label: 'Discover' },
  { to: 'decisions', label: 'Decisions' },
  { to: 'itinerary', label: 'Itinerary' },
  { to: 'map', label: 'Map' },
  { to: 'money', label: 'Money' },
  { to: 'final', label: 'Final plan' },
  { to: 'members', label: 'Members' },
];

export function TripLayout() {
  const { tripId = '' } = useParams();
  const { data, isPending, error, refetch } = useTrip(tripId);
  const { pathname } = useLocation();
  const view = pathname.split('/').pop() ?? '';
  const live = useTripLive(tripId, view);
  const members = useMembers(tripId).data ?? [];
  if (isPending) return <Loading />;
  if (error)
    return error instanceof ApiError && error.status === 404 ? (
      <section className="py-16 text-center">
        <h1>Trip not found</h1>
        <p className="mt-2 text-text-muted">It doesn't exist or you're not a member.</p>
      </section>
    ) : (
      <ErrorState error={error} retry={refetch} />
    );

  const { trip, counts } = data;
  const [a, b] = tone(trip.id);
  const c = countdown(trip.startDate, trip.endDate);
  return (
    <div>
      <header
        className="rv-grain relative mb-6 overflow-hidden print:hidden rounded-3xl px-5 pt-7 text-white shadow-card md:px-8"
        style={{ background: `linear-gradient(135deg, ${a} 0%, ${b} 130%)` }}
      >
        <motion.div
          aria-hidden
          className="absolute -top-24 -right-16 size-72 rounded-full bg-white/10 blur-3xl"
          animate={{ x: [0, -30, 0], y: [0, 20, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-[30px] leading-tight md:text-[38px]">{trip.name}</h1>
              {trip.status !== 'planning' && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] capitalize">
                  {trip.status}
                </span>
              )}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-[14px] text-white/75 tabular-nums">
              <span>{formatRange(trip.startDate, trip.endDate)}</span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-4" strokeWidth={1.75} aria-hidden />
                {counts.members} {counts.members === 1 ? 'member' : 'members'}
              </span>
              <span>{trip.currency}</span>
            </p>
            <div className="mt-3">
              <LivePresence
                status={live.status}
                presence={live.presence}
                me={live.me}
                members={members}
              />
            </div>
          </div>
          <p className="text-right">
            <span className="block font-serif text-[40px] leading-none tabular-nums">{c.big}</span>
            <span className="text-[12px] text-white/70">{c.small}</span>
          </p>
        </div>
        <nav
          aria-label="Trip sections"
          className="rv-scrollbar-none relative -mx-1 mt-6 flex gap-1 overflow-x-auto pb-3"
        >
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                cn(
                  'relative inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[14px] font-medium transition-colors md:min-h-9',
                  isActive ? 'text-ink' : 'text-white/75 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="trip-tab-pill"
                      className="absolute inset-0 rounded-full bg-white"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  <span className="relative">{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </header>
      <motion.div
        key={pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <Outlet context={data} />
      </motion.div>
      {!/\/(itinerary|final)$/.test(pathname) && <AskAiDock tripId={tripId} />}
      <LiveFeed activity={live.activity} members={members} current={view} dismiss={live.dismiss} />
    </div>
  );
}
