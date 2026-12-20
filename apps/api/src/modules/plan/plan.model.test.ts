import { describe, expect, it } from 'vitest';
import { bestOrder, homeLegs, orderOf, pace, straightLineMatrix } from './plan.model.js';

const stop = (id: string, latitude: number, longitude: number) => ({
  id,
  name: id,
  latitude,
  longitude,
});

describe('route model', () => {
  // Delhi origin; user added Kasol, Shimla, Manali (Shimla is on the way, so visit it first).
  const stops = [
    stop('origin', 28.61, 77.21),
    stop('kasol', 32.01, 77.31),
    stop('shimla', 31.1, 77.17),
    stop('manali', 32.24, 77.19),
  ];
  const m = straightLineMatrix(stops);

  it('finds the order with the least driving, keeping the origin first', () => {
    const best = bestOrder(4, m.hours, true, true);
    expect(best[0]).toBe(0);
    // Shimla sits next to home (first or last: a round trip costs the same both ways)
    expect([best[1], best.at(-1)]).toContain(2);
    const asAdded = orderOf(stops, [0, 1, 2, 3], m, true);
    const opt = orderOf(stops, best, m, true);
    expect(opt.totalDriveHours).toBeLessThan(asAdded.totalDriveHours);
    expect(opt.legs).toHaveLength(4); // round trip back home
  });

  it('rates pace by driving hours per day and flags long legs', () => {
    const o = orderOf(stops, [0, 2, 3, 1], m, true);
    // 3 hill towns ≈ 3–4 h of driving: one day is too much, a month is easy
    expect(pace(o, 1, 3).level).not.toBe('relaxed');
    expect(pace(o, 30, 3).level).toBe('relaxed');
    // the long drive from home doesn't count towards in-trip pace
    expect(pace(o, 30, 3).longLegs).toHaveLength(0);
    expect(homeLegs(o)).toHaveLength(2);
    const far = orderOf(
      [stop('a', 19.07, 72.88), stop('b', 32.24, 77.19)],
      [0, 1],
      straightLineMatrix([stop('a', 19.07, 72.88), stop('b', 32.24, 77.19)]),
      false,
    );
    expect(pace(far, 5, 1).longLegs).toHaveLength(1);
  });
});
