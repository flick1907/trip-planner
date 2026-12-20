import type { Destination, RecommendedPlace } from '@rendezvous/shared';
import { Check, Plus, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { Stagger } from '@/components/motion';
import { useCreateDestination } from '@/features/destinations/api';
import { useRecommendations } from './api';
import { PlaceCard } from './PlaceCard';

/** D-029 picks for this trip's dates, one tap from the group shortlist. */
export function RecommendedStrip({
  tripId,
  startDate,
  endDate,
  existing,
}: {
  tripId: string;
  startDate: string;
  endDate: string;
  existing: Destination[];
}) {
  const recs = useRecommendations({ startDate, endDate, vibes: [], limit: 8 });
  if (!recs.data?.places.length) return null;
  const taken = new Set(existing.map((d) => d.title.toLowerCase()));
  return (
    <section aria-labelledby="recs-h" className="min-w-0">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="recs-h" className="flex items-center gap-2 text-[17px] font-semibold">
            <Sparkles className="size-4 text-accent" aria-hidden /> Good for your dates
          </h2>
          <p className="text-[13px] text-text-muted">
            Ranked on season, weather and crowds for these days. Estimates, not bookings.
          </p>
        </div>
      </div>
      <Stagger className="rv-scrollbar-none -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {recs.data.places.map((p) => (
          <div key={p.id} className="w-[260px] shrink-0 snap-start">
            <PlaceCard
              place={p}
              size="compact"
              month={Number(startDate.slice(5, 7)) - 1}
              action={
                <SuggestButton tripId={tripId} place={p} done={taken.has(p.name.toLowerCase())} />
              }
            />
          </div>
        ))}
      </Stagger>
    </section>
  );
}

function SuggestButton({
  tripId,
  place,
  done,
}: {
  tripId: string;
  place: RecommendedPlace;
  done: boolean;
}) {
  const create = useCreateDestination(tripId);
  const added = done || create.isSuccess;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      disabled={added || create.isPending}
      title={create.error?.message}
      onClick={(e) => {
        e.stopPropagation();
        create.mutate({
          // Catalogue coordinates, not a geocoder result → provider 'manual'.
          place: {
            provider: 'manual',
            name: place.name,
            address: `${place.state}, India`,
            latitude: place.latitude,
            longitude: place.longitude,
          },
          title: place.name,
          category: 'sightseeing',
        });
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-semibold whitespace-nowrap text-ink disabled:opacity-80"
    >
      {added ? (
        <Check className="size-4 text-success" aria-hidden />
      ) : (
        <Plus className="size-4" aria-hidden />
      )}
      {added ? 'Suggested' : create.error ? 'Retry' : 'Suggest to group'}
    </motion.button>
  );
}
