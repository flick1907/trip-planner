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
} as const satisfies Record<string, readonly MemberRole[]>;

export type Action = keyof typeof PERMISSIONS;

export const can = (role: MemberRole, action: Action) =>
  (PERMISSIONS[action] as readonly MemberRole[]).includes(role);
