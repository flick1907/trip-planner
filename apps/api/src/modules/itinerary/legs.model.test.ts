import type { ItineraryItem, Leg } from '@rendezvous/shared';
import { describe, expect, it } from 'vitest';
import { feasibility, itemMinutes } from './legs.model.js';

const item = (id: string, p: Partial<ItineraryItem>) =>
  ({ id, startTime: null, endTime: null, durationMinutes: null, ...p }) as ItineraryItem;
const leg = (a: string, b: string, min: number | null): Leg => ({
  fromItemId: a,
  toItemId: b,
  distanceM: min === null ? null : min * 1000,
  durationS: min === null ? null : min * 60,
  mode: 'driving',
  status: min === null ? 'unavailable' : 'ok',
  source: min === null ? null : 'external_api',
});

describe('day feasibility', () => {
  it('flags being late for the next timed stop', () => {
    const a = item('a', { startTime: '09:00', endTime: '11:00' });
    const b = item('b', { startTime: '11:30', endTime: '13:00' });
    const f = feasibility([a, b], [leg('a', 'b', 75)]);
    expect(f.conflicts).toEqual([{ fromItemId: 'a', toItemId: 'b', lateByMin: 45 }]);
    expect(f.level).toBe('overloaded');
    expect(f).toMatchObject({ activityMin: 210, travelMin: 75 });
  });

  it('ok / tight / overloaded / unknown by total time', () => {
    const a = item('a', { durationMinutes: 240 });
    const b = item('b', { durationMinutes: 240 });
    expect(feasibility([a, b], [leg('a', 'b', 60)]).level).toBe('ok'); // 9h
    expect(feasibility([a, b], [leg('a', 'b', 180)]).level).toBe('tight'); // 11h
    expect(feasibility([a, b], [leg('a', 'b', 400)]).level).toBe('overloaded'); // >14h
    expect(feasibility([a, b], [leg('a', 'b', null)]).level).toBe('unknown');
    expect(feasibility([a, item('c', {})], []).untimedItems).toBe(1);
    expect(itemMinutes(item('x', { startTime: '10:15', endTime: '12:00' }))).toBe(105);
  });
});
