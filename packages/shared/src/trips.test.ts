import { describe, expect, it } from 'vitest';
import { createTripSchema, updateTripSchema } from './trips.js';

const base = { name: 'Lisbon', startDate: '2027-03-10', endDate: '2027-03-14', currency: 'EUR' };

describe('createTripSchema', () => {
  it('accepts a valid trip', () => expect(createTripSchema.safeParse(base).success).toBe(true));
  it('rejects a same-day trip (D-027: at least one night)', () =>
    expect(createTripSchema.safeParse({ ...base, endDate: base.startDate }).success).toBe(false));
  it.each([
    ['end before start', { endDate: '2027-03-09' }],
    ['over 90 days', { endDate: '2027-06-09' }],
    ['lowercase currency', { currency: 'eur' }],
    ['unknown currency', { currency: 'ZZZ' }],
    ['bad date', { startDate: '2027-02-30' }],
    ['empty name', { name: ' ' }],
    ['unknown key', { status: 'archived' }],
  ])('rejects %s', (_, patch) =>
    expect(createTripSchema.safeParse({ ...base, ...patch }).success).toBe(false),
  );
  it('allows exactly 90 days', () =>
    expect(
      createTripSchema.safeParse({ ...base, startDate: '2027-01-01', endDate: '2027-04-01' })
        .success,
    ).toBe(true));
});

describe('updateTripSchema', () => {
  it('cannot archive via PATCH', () =>
    expect(updateTripSchema.safeParse({ status: 'archived' }).success).toBe(false));
});
