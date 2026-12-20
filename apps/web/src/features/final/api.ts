import type { FinalItinerary } from '@rendezvous/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const useFinalItinerary = (tripId: string) =>
  useQuery({
    queryKey: ['trip', tripId, 'final'],
    queryFn: () => api<FinalItinerary>(`/trips/${tripId}/final-itinerary`),
  });
