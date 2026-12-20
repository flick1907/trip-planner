import { describe, expect, it } from 'vitest';
import {
  comfort,
  inWindow,
  monthlyProfile,
  score,
  seasonIndex,
  vibeMatch,
} from './recommendations.model.js';

const days = (from: string, n: number, f: (d: string) => number) =>
  Array.from({ length: n }, (_, i) => {
    const date = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { date, views: f(date) };
  });

describe('recommendation model', () => {
  it('window matching wraps the new year', () => {
    const s = days('2025-12-20', 20, () => 1);
    expect(inWindow(s, '2026-12-28', '2027-01-03').map((d) => d.date)).toEqual([
      '2025-12-28',
      '2025-12-29',
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
  });
  it('season index sees a winter spike and ignores tiny articles', () => {
    const v = days('2024-01-01', 730, (d) => (d.slice(5, 7) === '12' ? 300 : 100));
    expect(seasonIndex(v, '2026-12-24', '2026-12-31')).toBeGreaterThan(2);
    expect(
      seasonIndex(
        days('2024-01-01', 730, () => 3),
        '2026-12-24',
        '2026-12-31',
      ),
    ).toBeNull();
  });
  it('snow helps snow-seekers and hurts others; monsoon hurts everyone', () => {
    const snowy = { avgMinC: -5, avgMaxC: 4, wetDayShare: 0.3, snowDayShare: 0.5 };
    expect(comfort(snowy, ['snow'])).toBeGreaterThan(comfort(snowy, ['beach']));
    expect(
      comfort({ avgMinC: 24, avgMaxC: 29, wetDayShare: 0.9, snowDayShare: 0 }, []),
    ).toBeLessThan(0.6);
  });
  it('vibes steer the score', () => {
    expect(vibeMatch(['beach', 'food'], ['beach'])).toBe(1);
    expect(vibeMatch(['heritage'], [])).toBeNull();
    expect(score(1.4, 0.9, 1)).toBeGreaterThan(score(1.4, 0.9, 0));
    // strong peaks stay distinguishable instead of tying at 100
    expect(score(2.2, 1, null)).toBeGreaterThan(score(1.6, 1, null));
    expect(score(2.2, 1, null)).toBeLessThan(100);
  });
  it('builds a 12-month demand profile and refuses thin data', () => {
    const days = Array.from({ length: 730 }, (_, i) => {
      const d = new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
      return { date: d, views: d.slice(5, 7) === '12' ? 300 : 100 };
    });
    const prof = monthlyProfile(days)!;
    expect(prof).toHaveLength(12);
    expect(prof[11]).toBe(3);
    expect(prof[5]).toBe(1);
    expect(monthlyProfile(days.slice(0, 100))).toBeNull();
  });
});
