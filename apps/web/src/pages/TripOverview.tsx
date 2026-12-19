import type { TripWithMembership } from '@rendezvous/shared';
import { useOutletContext } from 'react-router';
import { PlanningAssistant } from '@/features/planning/PlanningAssistant';

export function TripOverview() {
  const ctx = useOutletContext<TripWithMembership>();
  const { trip } = ctx;
  return (
    <div className="flex flex-col gap-6">
      {/* The assistant also carries the invite prompt (step 1). */}
      {trip.status !== 'archived' && <PlanningAssistant ctx={ctx} />}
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
