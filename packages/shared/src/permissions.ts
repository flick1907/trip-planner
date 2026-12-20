import type { MemberRole } from './trips.js';

/**
 * AUTH_AND_PERMISSIONS.md §Permission matrix — the single source for role checks.
 * Ownership-dependent rules (own record, creator, receiver) are applied by services on top.
 */
export const PERMISSIONS = {
  'trip.view': ['member', 'admin', 'owner'],
  'trip.edit': ['admin', 'owner'],
  'trip.archive': ['owner'],
  'trip.transferOwnership': ['owner'],
  'invitation.manage': ['admin', 'owner'],
  'invitation.grantAdmin': ['owner'],
  'member.changeRole': ['owner'],
  'member.removeMember': ['admin', 'owner'],
  'member.removeAdmin': ['owner'],
  'destination.editAny': ['admin', 'owner'],
  'destination.confirm': ['admin', 'owner'],
  /** Edit the itinerary directly when the trip's itineraryEditPolicy is `admins`. */
  'itinerary.editRestricted': ['admin', 'owner'],
  /** Close/cancel any poll and record decisions (creators may close/cancel their own). */
  'poll.manage': ['admin', 'owner'],
  /** Void any expense, record a settlement for someone else, confirm/reject on a receiver's behalf. */
  'expense.manage': ['admin', 'owner'],
} as const satisfies Record<string, readonly MemberRole[]>;

/** AUTH_AND_PERMISSIONS §Itinerary: policy `members` → any member; `admins` → organisers, members only propose. */
export const canEditItinerary = (role: MemberRole, policy: 'members' | 'admins') =>
  policy === 'members' || can(role, 'itinerary.editRestricted');

export type Action = keyof typeof PERMISSIONS;

export const can = (role: MemberRole, action: Action) =>
  (PERMISSIONS[action] as readonly MemberRole[]).includes(role);
