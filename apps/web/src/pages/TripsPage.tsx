import { daysBetween } from '@rendezvous/shared';
import { ArrowUpRight, Compass, Plus, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router';
import { fadeUp, Stagger, TiltCard } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Loading } from '@/components/ui/states';
import { useTrips } from '@/features/trips/api';
import { formatRange } from '@/lib/format';
import { countdown, tone } from '@/lib/trip-look';

export function TripsPage() {
  const { data, isPending, error, refetch } = useTrips();
  if (isPending) return <Loading />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (data.length === 0)
    return (
      <EmptyState
        title="Plan your first trip"
        body="Create a trip, then invite your group with one link."
        action={
          <Button asChild>
            <Link to="/trips/new">Create a trip</Link>
          </Button>
        }
      />
    );

  return (
    <section>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">
            Your trips
          </p>
          <h1 className="mt-1 font-serif text-[34px] leading-tight">Where to next?</h1>
        </div>
        <Button asChild variant="secondary">
          <Link to="/explore">
            <Compass className="size-4" strokeWidth={1.75} aria-hidden /> Explore ideas
          </Link>
        </Button>
      </div>
      <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {data.map(({ trip, membership, counts }) => {
          const [a, b] = tone(trip.id);
          const c = countdown(trip.startDate, trip.endDate);
          const nights = daysBetween(trip.startDate, trip.endDate);
          return (
            <motion.div key={trip.id} variants={fadeUp}>
              <TiltCard
                max={5}
                className="h-full rounded-2xl shadow-card transition-shadow hover:shadow-lift"
              >
                <Link
                  to={`/trips/${trip.id}`}
                  className="rv-grain group flex h-[220px] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white"
                  style={{ background: `linear-gradient(140deg, ${a} 0%, ${b} 120%)` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                      {trip.status !== 'planning' && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 capitalize">
                          {trip.status}
                        </span>
                      )}
                      {membership.role !== 'member' && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 capitalize">
                          {membership.role}
                        </span>
                      )}
                    </div>
                    <ArrowUpRight
                      className="size-5 opacity-60 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </div>
                  <div>
                    <p className="font-serif text-[44px] leading-none tabular-nums">{c.big}</p>
                    <p className="mt-1 text-[12px] text-white/70">{c.small}</p>
                  </div>
                  <div>
                    <h2 className="truncate font-serif text-[21px] leading-tight">{trip.name}</h2>
                    <p className="mt-1 flex items-center gap-3 text-[12.5px] text-white/75 tabular-nums">
                      <span>{formatRange(trip.startDate, trip.endDate)}</span>
                      <span>
                        {nights} night{nights === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" aria-hidden /> {counts.members}
                        <span className="sr-only">members</span>
                      </span>
                    </p>
                  </div>
                </Link>
              </TiltCard>
            </motion.div>
          );
        })}
        <motion.div variants={fadeUp}>
          <Link
            to="/trips/new"
            className="group grid h-[220px] place-items-center rounded-2xl border-2 border-dashed border-border-strong text-text-muted transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
          >
            <span className="flex flex-col items-center gap-2 font-medium">
              <motion.span
                whileHover={{ rotate: 90 }}
                className="grid size-12 place-items-center rounded-full bg-surface shadow-card"
              >
                <Plus className="size-5" aria-hidden />
              </motion.span>
              New trip
            </span>
          </Link>
        </motion.div>
      </Stagger>
    </section>
  );
}
