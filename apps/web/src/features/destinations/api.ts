import type {
  CreateDestinationInput,
  Destination,
  PlaceSearchResponse,
  UpdateDestinationInput,
} from '@rendezvous/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const key = (tripId: string) => ['trip', tripId, 'destinations'] as const;

// shortcut: first page only (max 100), add cursor paging when trips outgrow it.
export const useDestinations = (tripId: string) =>
  useQuery({
    queryKey: key(tripId),
    queryFn: () => api<Destination[]>(`/trips/${tripId}/destinations?limit=100`),
  });

export const usePlaceSearch = (q: string) =>
  useQuery({
    queryKey: ['places', q],
    enabled: q.trim().length >= 3,
    staleTime: 5 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: () => api<PlaceSearchResponse>(`/places/search?q=${encodeURIComponent(q.trim())}`),
  });

function useDestMutation<V, R>(tripId: string, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: key(tripId) }),
  });
}

export const useCreateDestination = (tripId: string) =>
  useDestMutation(tripId, (body: CreateDestinationInput) =>
    api<Destination>(`/trips/${tripId}/destinations`, { method: 'POST', body }),
  );
export const useUpdateDestination = (tripId: string) =>
  useDestMutation(tripId, ({ id, ...body }: UpdateDestinationInput & { id: string }) =>
    api<Destination>(`/trips/${tripId}/destinations/${id}`, { method: 'PATCH', body }),
  );
export const useDeleteDestination = (tripId: string) =>
  useDestMutation(tripId, (id: string) =>
    api<void>(`/trips/${tripId}/destinations/${id}`, { method: 'DELETE' }),
  );
