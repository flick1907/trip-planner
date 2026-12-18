import { describe, expect, it } from 'vitest';
import { can } from './permissions.js';

describe('permission matrix', () => {
  it.each([
    ['member', 'trip.view', true],
    ['member', 'trip.edit', false],
    ['admin', 'trip.edit', true],
    ['admin', 'trip.archive', false],
    ['owner', 'trip.archive', true],
    ['admin', 'invitation.manage', true],
    ['member', 'invitation.manage', false],
    ['admin', 'invitation.grantAdmin', false],
    ['admin', 'member.changeRole', false],
    ['owner', 'member.changeRole', true],
    ['admin', 'member.removeMember', true],
    ['admin', 'member.removeAdmin', false],
    ['owner', 'trip.transferOwnership', true],
  ] as const)('%s %s → %s', (role, action, expected) => {
    expect(can(role, action)).toBe(expected);
  });
});
