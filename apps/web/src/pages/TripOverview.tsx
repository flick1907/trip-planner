import type { TripWithMembership } from '@rendezvous/shared';
import { can } from '@rendezvous/shared';
import { UserPlus } from 'lucide-react';
import { Link, useLocation, useOutletContext } from 'react-router';
import { Button } from '@/components/ui/button';

export function TripOverview() {
  const { trip, membership, counts } = useOutletContext<TripWithMembership>();
  const justCreated = (useLocation().state as { justCreated?: boolean } | null)?.justCreated;
  const canInvite = can(membership.role, 'invitation.manage');

  return (
    <div className="flex max-w-[680px] flex-col gap-6">
      {canInvite && (justCreated || counts.members === 1) && (
        <section className="rounded-md border border-border bg-surface p-5">
          <h2 className="font-sans text-[18px] leading-[26px]">Invite your group</h2>
          <p className="mt-1 text-text-muted">
            Share one link so everyone can join and plan together.
          </p>
          <Button asChild className="mt-4">
            <Link to="../members">
              <UserPlus className="size-4" strokeWidth={1.75} aria-hidden />
              Create invite link
            </Link>
          </Button>
        </section>
      )}
      {trip.description && (
        <section>
          <h2 className="text-[12px] font-medium tracking-[0.04em] text-text-muted uppercase">
            About this trip
          </h2>
          <p className="mt-2 whitespace-pre-line">{trip.description}</p>
        </section>
      )}
    </div>
  );
}
