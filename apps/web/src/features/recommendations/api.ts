import type { RecommendationBrief, Recommendations, RecommendationVibe } from '@rendezvous/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

type Q = { startDate?: string; endDate?: string; vibes: RecommendationVibe[]; limit?: number };
const qs = (q: Q) =>
  new URLSearchParams({
    startDate: q.startDate!,
    endDate: q.endDate!,
    ...(q.vibes.length ? { vibes: q.vibes.join(',') } : {}),
    ...(q.limit ? { limit: String(q.limit) } : {}),
  });
const ok = (q: Q) => !!q.startDate && !!q.endDate && q.endDate > q.startDate;

export const useRecommendations = (q: Q) =>
  useQuery({
    queryKey: ['recs', q.startDate, q.endDate, [...q.vibes].sort().join(','), q.limit],
    enabled: ok(q),
    staleTime: 30 * 60_000,
    placeholderData: (prev) => prev,
    queryFn: () => api<Recommendations>(`/recommendations?${qs(q)}`),
  });

/** AI editorial (Gemini); null when AI is unavailable. Never blocks the list. */
export const useBrief = (q: Q, enabled = true) =>
  useQuery({
    queryKey: ['recs-brief', q.startDate, q.endDate, [...q.vibes].sort().join(',')],
    enabled: enabled && ok(q),
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: () => api<RecommendationBrief | null>(`/recommendations/brief?${qs(q)}`),
  });
