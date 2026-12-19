import type { AssistantMessage, AssistantThread } from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';

const key = (tripId: string) => ['trip', tripId, 'assistant'] as const;
export const useAssistant = (tripId: string) =>
  useQuery({
    queryKey: key(tripId),
    queryFn: () => api<AssistantThread>(`/trips/${tripId}/assistant`),
  });

/** Optimistically shows the user's message; on error the server refunded the credit, so we just refetch. */
export function useSendMessage(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message: string) =>
      api<{ messages: AssistantMessage[]; credits: AssistantThread['credits'] }>(
        `/trips/${tripId}/assistant/messages`,
        { method: 'POST', body: { message } },
      ),
    onMutate: async (message) => {
      await qc.cancelQueries({ queryKey: key(tripId) });
      const prev = qc.getQueryData<AssistantThread>(key(tripId));
      if (prev)
        qc.setQueryData<AssistantThread>(key(tripId), {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: `pending-${Date.now()}`,
              role: 'user',
              content: message,
              suggestions: [],
              createdAt: new Date().toISOString(),
            },
          ],
        });
      return { prev };
    },
    onSuccess: (data) =>
      qc.setQueryData<AssistantThread>(key(tripId), (t) =>
        t
          ? {
              ...t,
              credits: data.credits,
              messages: [
                ...t.messages.filter((m) => !m.id.startsWith('pending-')),
                ...data.messages,
              ],
            }
          : t,
      ),
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key(tripId), ctx.prev);
      if (e instanceof ApiError && e.code === 'RATE_LIMITED')
        void qc.invalidateQueries({ queryKey: key(tripId) });
    },
  });
}
