import type {
  CreateInvitationInput,
  CreateTripInput,
  Invitation,
  InvitationPreview,
  Member,
  Membership,
  TripWithMembership,
} from '@rendezvous/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const keys = {
  trips: ['trips'] as const,
  trip: (id: string) => ['trip', id] as const,
  members: (id: string) => ['trip', id, 'members'] as const,
  invitations: (id: string) => ['trip', id, 'invitations'] as const,
};

export const useTrips = () =>
  useQuery({ queryKey: keys.trips, queryFn: () => api<TripWithMembership[]>('/trips') });
export const useTrip = (id: string) =>
  useQuery({ queryKey: keys.trip(id), queryFn: () => api<TripWithMembership>(`/trips/${id}`) });
export const useMembers = (id: string) =>
  useQuery({ queryKey: keys.members(id), queryFn: () => api<Member[]>(`/trips/${id}/members`) });
export const useInvitations = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: keys.invitations(id),
    enabled,
    queryFn: () => api<Invitation[]>(`/trips/${id}/invitations`),
  });
export const useInvitationPreview = (token: string) =>
  useQuery({
    queryKey: ['invitation', token],
    retry: false,
    queryFn: () => api<InvitationPreview>(`/invitations/${token}`),
  });

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTripInput) =>
      api<TripWithMembership>('/trips', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.trips }),
  });
}

/** Any change to membership refreshes the trip, its members and invitations. */
function useTripMutation<V, R>(tripId: string, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['trip', tripId] }),
        qc.invalidateQueries({ queryKey: keys.trips }),
      ]),
  });
}

export const useCreateInvitation = (tripId: string) =>
  useTripMutation(tripId, (input: Partial<CreateInvitationInput>) =>
    api<{ invitation: Invitation; url: string }>(`/trips/${tripId}/invitations`, {
      method: 'POST',
      body: input,
    }),
  );
export const useRevokeInvitation = (tripId: string) =>
  useTripMutation(tripId, (id: string) =>
    api<void>(`/trips/${tripId}/invitations/${id}`, { method: 'DELETE' }),
  );
export const useChangeRole = (tripId: string) =>
  useTripMutation(tripId, (v: { memberId: string; role: 'admin' | 'member' }) =>
    api<{ membership: Membership }>(`/trips/${tripId}/members/${v.memberId}`, {
      method: 'PATCH',
      body: { role: v.role },
    }),
  );
export const useRemoveMember = (tripId: string) =>
  useTripMutation(tripId, (memberId: string) =>
    api<void>(`/trips/${tripId}/members/${memberId}`, { method: 'DELETE' }),
  );
export const useTransferOwnership = (tripId: string) =>
  useTripMutation(tripId, (memberId: string) =>
    api(`/trips/${tripId}/transfer-ownership`, { method: 'POST', body: { memberId } }),
  );
export function useAcceptInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      api<TripWithMembership>(`/invitations/${token}/accept`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.trips }),
  });
}
