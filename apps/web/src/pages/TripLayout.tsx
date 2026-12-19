import { Users } from 'lucide-react';
import { motion } from 'motion/react';
import { NavLink, Outlet, useLocation, useParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { ErrorState, Loading } from '@/components/ui/states';
import { useTrip } from '@/features/trips/api';
import { ApiError } from '@/lib/api';
import { formatRange } from '@/lib/format';
import { cn } from '@/lib/utils';

// Only tabs whose features exist are shown; the rest arrive with their phases.
const tabs = [
  { to: 'overview', label: 'Overview' },
  { to: 'discover', label: 'Discover' },
  { to: 'decisions', label: 'Decisions' },
  { to: 'itinerary', label: 'Itinerary' },
  { to: 'members', label: 'Members' },
];

export function TripLayout() {
  const { tripId = '' } = useParams();
  const { data, isPending, error, refetch } = useTrip(tripId);
  const { pathname } = useLocation();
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
  return (
    <div>
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1>{trip.name}</h1>
          {trip.status !== 'planning' && (
            <Badge tone={trip.status === 'confirmed' ? 'filled' : 'muted'}>{trip.status}</Badge>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-text-muted tabular-nums">
          <span>{formatRange(trip.startDate, trip.endDate)}</span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-4" strokeWidth={1.75} aria-hidden />
            {counts.members} {counts.members === 1 ? 'member' : 'members'}
          </span>
          <span>{trip.currency}</span>
        </p>
        <nav aria-label="Trip sections" className="mt-4 flex gap-1 border-b border-border">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                cn(
                  'relative px-3 py-2 text-[15px] min-h-11 md:min-h-0 inline-flex items-center transition-colors',
                  isActive ? 'font-medium text-primary' : 'text-text-muted hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {t.label}
                  {isActive && (
                    <motion.span
                      layoutId="trip-tab-underline"
                      className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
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
    </div>
  );
}
