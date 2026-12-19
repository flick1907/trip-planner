import { describe, expect, it } from 'vitest';
import { checkTripDates, planningToday, timesOverlap } from './rules.js';

describe('planning rules', () => {
  it('today is the earliest-time-zone date', () => {
    expect(planningToday(new Date('2026-12-19T11:59:00Z'))).toBe('2026-12-18');
    expect(planningToday(new Date('2026-12-19T12:00:00Z'))).toBe('2026-12-19');
  });
  it('rejects past starts, same-day ends, too long and too far ahead', () => {
    const t = '2026-12-19';
    expect(checkTripDates({ startDate: '2026-12-19', endDate: '2026-12-20' }, t)).toEqual([]);
    expect(
      checkTripDates({ startDate: '2026-12-18', endDate: '2026-12-20' }, t).map((i) => i.path),
    ).toEqual(['startDate']);
    expect(
      checkTripDates({ startDate: '2026-12-20', endDate: '2026-12-20' }, t)[0]!.message,
    ).toMatch(/after the start/);
    expect(
      checkTripDates({ startDate: '2026-12-20', endDate: '2027-06-20' }, t)[0]!.message,
    ).toMatch(/at most 90/);
    expect(
      checkTripDates({ startDate: '2029-01-01', endDate: '2029-01-05' }, t)[0]!.message,
    ).toMatch(/2 years/);
  });
  it('an ongoing trip may keep its past start when only other fields change', () => {
    expect(
      checkTripDates({ startDate: '2026-12-10', endDate: '2026-12-25' }, '2026-12-19', {}),
    ).toEqual([]);
  });
  it('detects overlapping times but allows back-to-back', () => {
    expect(timesOverlap({ start: '09:00', end: '10:00' }, { start: '09:30', end: '11:00' })).toBe(
      true,
    );
    expect(timesOverlap({ start: '09:00', end: '10:00' }, { start: '10:00', end: '11:00' })).toBe(
      false,
    );
  });
});
