import type {
  CreateItineraryItemInput,
  Itinerary,
  ItineraryLegs,
  ItineraryItem,
  MoveItineraryItemInput,
  UpdateItineraryItemInput,
} from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const key = (tripId: string) => ['trip', tripId, 'itinerary'] as const;
export const useItinerary = (tripId: string) =>
  useQuery({ queryKey: key(tripId), queryFn: () => api<Itinerary>(`/trips/${tripId}/itinerary`) });

/** Every change refetches; `optimistic` lets moves feel instant (rolled back on error). */
function useItinMutation<V, R>(
  tripId: string,
  fn: (v: V) => Promise<R>,
  optimistic?: (it: Itinerary, v: V) => Itinerary,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (v) => {
      if (!optimistic) return;
      await qc.cancelQueries({ queryKey: key(tripId) });
      const prev = qc.getQueryData<Itinerary>(key(tripId));
      if (prev) qc.setQueryData(key(tripId), optimistic(prev, v));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key(tripId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: key(tripId) }),
  });
}

export const useAddItem = (tripId: string) =>
  useItinMutation(tripId, ({ date, ...body }: CreateItineraryItemInput & { date: string }) =>
    api<ItineraryItem>(`/trips/${tripId}/itinerary/days/${date}/items`, { method: 'POST', body }),
  );
export const useUpdateItem = (tripId: string) =>
  useItinMutation(tripId, ({ id, ...body }: UpdateItineraryItemInput & { id: string }) =>
    api<ItineraryItem>(`/trips/${tripId}/itinerary/items/${id}`, { method: 'PATCH', body }),
  );
export const useDeleteItem = (tripId: string) =>
  useItinMutation(
    tripId,
    (v: { id: string; version: number }) =>
      api<void>(`/trips/${tripId}/itinerary/items/${v.id}?version=${v.version}`, {
        method: 'DELETE',
      }),
    (it, v) => ({
      ...it,
      days: it.days.map((d) => ({ ...d, items: d.items.filter((i) => i.id !== v.id) })),
    }),
  );

/** `order` is the item's new day order (ids), used for the optimistic view. */
export const useMoveItem = (tripId: string) =>
  useItinMutation(
    tripId,
    ({ id, ...body }: MoveItineraryItemInput & { id: string; order?: string[] }) => {
      const { order: _o, ...payload } = body;
      void _o;
      return api<ItineraryItem>(`/trips/${tripId}/itinerary/items/${id}/move`, {
        method: 'POST',
        body: payload,
      });
    },
    (it, v) => {
      const item = it.days.flatMap((d) => d.items).find((i) => i.id === v.id);
      if (!item) return it;
      return {
        ...it,
        days: it.days.map((d) => {
          const rest = d.items.filter((i) => i.id !== v.id);
          if (d.date !== v.toDate) return { ...d, items: rest };
          const moved = { ...item, date: v.toDate };
          if (v.order)
            return {
              ...d,
              items: v.order
                .map((id) => (id === v.id ? moved : rest.find((i) => i.id === id)!))
                .filter(Boolean),
            };
          const at = v.beforeItemId
            ? rest.findIndex((i) => i.id === v.beforeItemId)
            : v.afterItemId
              ? rest.findIndex((i) => i.id === v.afterItemId) + 1
              : rest.length;
          return { ...d, items: [...rest.slice(0, at), moved, ...rest.slice(at)] };
        }),
      };
    },
  );

/** Road legs + day feasibility (D-034). Shares the itinerary key prefix so item edits refresh it. */
export const useItineraryLegs = (tripId: string) =>
  useQuery({
    queryKey: [...key(tripId), 'legs'],
    queryFn: () => api<ItineraryLegs>(`/trips/${tripId}/itinerary/legs`),
  });
