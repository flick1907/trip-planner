import { describe, expect, it } from 'vitest';
import { crowdAndPrice, demandIndex, pastWindows, summariseWeather } from './insights.model.js';

const series = (from: string, days: number, f: (d: string) => number) =>
  Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    return { date: d, views: f(d) };
  });

describe('insights model', () => {
  it('uses only past windows that are over', () => {
    expect(pastWindows('2026-12-25', '2026-12-31', '2026-12-19')).toEqual([
      { start: '2025-12-25', end: '2025-12-31' },
      { start: '2024-12-25', end: '2024-12-31' },
    ]);
  });

  it('detects a seasonal spike and ignores low-traffic noise', () => {
    const spiky = series('2024-01-01', 730, (d) => (d.slice(5) >= '12-11' ? 300 : 100));
    const r = demandIndex(spiky, pastWindows('2026-12-25', '2026-12-31', '2026-12-19'));
    expect(r!.index).toBeCloseTo(3, 1);
    expect(
      demandIndex(
        series('2024-01-01', 730, () => 5),
        [{ start: '2025-12-25', end: '2025-12-31' }],
      ),
    ).toBeNull();
  });

  it('maps score to crowd and a price range that never claims an exact price', () => {
    const peak = crowdAndPrice(1.4, [
      { name: 'Christmas', date: '2026-12-25', type: 'Gazetted Holiday', major: true },
    ]);
    expect(peak.crowd.level).toBe('peak');
    expect(peak.price.low).toBeLessThan(peak.price.high);
    expect(crowdAndPrice(null, null).crowd.level).toBe('normal');
    expect(crowdAndPrice(0.7, []).price.level).toBe('below');
  });

  it('summarises weather across years', () => {
    expect(
      summariseWeather([{ tmax: [10, 12], tmin: [0, 2], precip: [0, 5], snow: [1, 0] }]),
    ).toEqual({
      yearsCompared: 1,
      avgMaxC: 11,
      avgMinC: 1,
      wetDayShare: 0.5,
      snowDayShare: 0.5,
    });
    expect(summariseWeather([])).toBeNull();
  });
});
