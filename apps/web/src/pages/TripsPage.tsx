import { Plus, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Loading } from '@/components/ui/states';
import { useTrips } from '@/features/trips/api';
import { formatRange } from '@/lib/format';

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
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1>Your trips</h1>
        <Button asChild>
          <Link to="/trips/new">
            <Plus className="size-4" strokeWidth={1.75} aria-hidden />
            New trip
          </Link>
        </Button>
      </div>
      <ul className="divide-y divide-border rounded-md border border-border bg-surface">
        {data.map(({ trip, membership, counts }) => (
          <li key={trip.id}>
            <Link
              to={`/trips/${trip.id}`}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 hover:bg-bg-subtle"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{trip.name}</p>
                <p className="text-[13px] text-text-muted tabular-nums">
                  {formatRange(trip.startDate, trip.endDate)}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[13px] text-text-muted">
                {trip.status !== 'planning' && (
                  <Badge tone={trip.status === 'confirmed' ? 'filled' : 'muted'}>
                    {trip.status}
                  </Badge>
                )}
                {membership.role !== 'member' && <Badge tone="outline">{membership.role}</Badge>}
                <span className="inline-flex items-center gap-1">
                  <Users className="size-4" strokeWidth={1.75} aria-hidden />
                  {counts.members} <span className="sr-only">members</span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
