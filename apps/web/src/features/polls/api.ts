import type { CreatePollInput, DecisionInput, Poll } from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

const key = (tripId: string) => ['trip', tripId, 'polls'] as const;
export const usePolls = (tripId: string) =>
  useQuery({
    queryKey: key(tripId),
    queryFn: () => api<Poll[]>(`/trips/${tripId}/polls`),
    refetchInterval: 30_000,
  });

function usePollMutation<V, R>(tripId: string, fn: (v: V) => Promise<R>, also: string[][] = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () =>
      Promise.all([key(tripId), ...also].map((k) => qc.invalidateQueries({ queryKey: k }))),
  });
}
export const useCreatePoll = (tripId: string) =>
  usePollMutation(
    tripId,
    (body: Omit<CreatePollInput, 'resultsVisibility' | 'anonymous'> & Partial<CreatePollInput>) =>
      api<Poll>(`/trips/${tripId}/polls`, { method: 'POST', body }),
  );
export const useVote = (tripId: string) =>
  usePollMutation(tripId, (v: { pollId: string; optionId: string }) =>
    api<Poll>(`/trips/${tripId}/polls/${v.pollId}/vote`, {
      method: 'PUT',
      body: { optionId: v.optionId },
    }),
  );
export const useClosePoll = (tripId: string) =>
  usePollMutation(tripId, (pollId: string) =>
    api<Poll>(`/trips/${tripId}/polls/${pollId}/close`, { method: 'POST' }),
  );
export const useCancelPoll = (tripId: string) =>
  usePollMutation(tripId, (pollId: string) =>
    api<void>(`/trips/${tripId}/polls/${pollId}`, { method: 'DELETE' }),
  );
/** A decision may confirm a destination, so destinations refresh too. */
export const useDecide = (tripId: string) =>
  usePollMutation(
    tripId,
    ({ pollId, ...body }: DecisionInput & { pollId: string }) =>
      api<Poll>(`/trips/${tripId}/polls/${pollId}/decision`, { method: 'POST', body }),
    [['trip', tripId, 'destinations']],
  );
