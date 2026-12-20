import type { MyPlan, MyPlanInput, OffbeatSpots, RoutePlan } from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const useMyPlan = (tripId: string) =>
  useQuery({
    queryKey: ['trip', tripId, 'my-plan'],
    queryFn: () => api<MyPlan | null>(`/trips/${tripId}/budget/estimates/me`),
  });

export function useSaveMyPlan(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: MyPlanInput) =>
      api<MyPlan>(`/trips/${tripId}/budget/estimates/me`, { method: 'PUT', body }),
    onSuccess: (data) => {
      qc.setQueryData(['trip', tripId, 'my-plan'], data);
      void qc.invalidateQueries({ queryKey: ['trip', tripId, 'route-plan'] });
    },
  });
}

/** Depends on destinations too, so callers refetch it when the shortlist changes (key includes a stamp). */
export const useRoutePlan = (tripId: string, stamp: string) =>
  useQuery({
    queryKey: ['trip', tripId, 'route-plan', stamp],
    queryFn: () => api<RoutePlan>(`/trips/${tripId}/route-plan`),
    placeholderData: (prev) => prev,
  });

export const useOffbeat = (name: string, lat: number, lng: number) =>
  useQuery({
    queryKey: ['offbeat', name, lat.toFixed(3), lng.toFixed(3)],
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: () =>
      api<OffbeatSpots>(
        `/places/offbeat?${new URLSearchParams({ name, lat: String(lat), lng: String(lng) })}`,
      ),
  });
