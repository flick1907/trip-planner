import type { RecommendationVibe } from '@rendezvous/shared';
import type { DailyViews, WeatherDaily } from '../insights/insights.model.js';

// Pure scoring (D-029). Weights are model parameters, documented in DECISIONS.
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const r2 = (n: number) => Number(n.toFixed(2));

export type DailyWeather = {
  date: string;
  tmax: number;
  tmin: number;
  precip: number;
  snow: number;
}[];

/** Days in `series` whose month-day falls inside the trip window (any past year). */
export function inWindow<T extends { date: string }>(series: T[], start: string, end: string) {
  const s = start.slice(5);
  const e = end.slice(5);
  const wraps = e < s; // e.g. 12-28 → 01-03
  return series.filter((d) => {
    const md = d.date.slice(5);
    return wraps ? md >= s || md <= e : md >= s && md <= e;
  });
}

export function toWeatherDaily(days: DailyWeather): WeatherDaily {
  return {
    tmax: days.map((d) => d.tmax),
    tmin: days.map((d) => d.tmin),
    precip: days.map((d) => d.precip),
    snow: days.map((d) => d.snow),
  };
}

/** Seasonality: mean views in the window (+14-day lead-in) ÷ median daily views, over the past 2 years. */
export function seasonIndex(views: DailyViews, start: string, end: string) {
  const lead = (iso: string) =>
    new Date(Date.parse(`2001-${iso.slice(5)}T00:00:00Z`) - 14 * 86_400_000).toISOString();
  const win = inWindow(views, `2001-${lead(start).slice(5, 10)}`, end).map((v) => v.views);
  const sorted = views.map((v) => v.views).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1] ?? 0;
  if (win.length < 5 || median < 20) return null;
  return r2(win.reduce((a, b) => a + b, 0) / win.length / median);
}
/** Demand by calendar month (Jan..Dec): mean daily views ÷ median, from the same 2-year series. */
export function monthlyProfile(views: DailyViews) {
  const sorted = views.map((v) => v.views).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1] ?? 0;
  if (views.length < 300 || median < 20) return null;
  const sum = Array<number>(12).fill(0);
  const n = Array<number>(12).fill(0);
  for (const v of views) {
    const m = Number(v.date.slice(5, 7)) - 1;
    sum[m]! += v.views;
    n[m]!++;
  }
  return sum.map((t, m) => (n[m] ? r2(t / n[m]! / median) : 0));
}

/** Recommendation thresholds (D-029): below these a place is not shown at all. */
export const MIN_SCORE = 50;
export const MIN_WEATHER_DAYS = 5;

export const seasonLabel = (i: number) =>
  i >= 1.35 ? 'peak' : i >= 1.08 ? 'in season' : i >= 0.9 ? 'shoulder' : 'off-season';

export type WeatherSummary = {
  avgMinC: number;
  avgMaxC: number;
  wetDayShare: number;
  snowDayShare: number;
};

/** 0..1 comfort for sightseeing; snow is a plus only for snow-seekers. */
export function comfort(w: WeatherSummary | null, vibes: RecommendationVibe[]) {
  if (!w) return 0.5;
  const t = w.avgMaxC;
  let c = 1 - (t < 16 ? (16 - t) * 0.05 : t > 32 ? (t - 32) * 0.09 : 0);
  c -= 0.9 * Math.max(0, w.wetDayShare - 0.25);
  if (vibes.includes('snow')) c += 0.6 * w.snowDayShare + (w.avgMinC <= 0 ? 0.15 : -0.2);
  else c -= 0.25 * w.snowDayShare;
  return clamp01(c);
}

export function vibeMatch(placeVibes: RecommendationVibe[], wanted: RecommendationVibe[]) {
  if (!wanted.length) return null;
  return wanted.filter((v) => placeVibes.includes(v)).length / wanted.length;
}

export function score(season: number | null, comfortScore: number, match: number | null) {
  // Saturating curve: a hard clamp let every December peak place tie at 100.
  const s = season === null ? 0.45 : clamp01(1 - Math.exp(-Math.max(0, season - 0.75) / 0.7));
  const raw =
    match === null ? 0.55 * s + 0.45 * comfortScore : 0.35 * s + 0.3 * comfortScore + 0.35 * match;
  return Math.round(raw * 100);
}

export function reasons(
  p: { name: string },
  season: number | null,
  w: WeatherSummary | null,
  wanted: RecommendationVibe[],
  placeVibes: RecommendationVibe[],
) {
  const out: string[] = [];
  if (season !== null) {
    if (season >= 1.08)
      out.push(
        `Popular around these dates — interest runs ${Math.round((season - 1) * 100)}% above its yearly norm.`,
      );
    else if (season < 0.9) out.push('Off-season for these dates — quieter, usually better value.');
  }
  if (w) {
    if (w.snowDayShare >= 0.15)
      out.push(`Snow on ${Math.round(w.snowDayShare * 100)}% of these days in past years.`);
    else if (w.wetDayShare >= 0.5)
      out.push(`Rainy then — wet on ${Math.round(w.wetDayShare * 100)}% of days.`);
    out.push(`Typically ${Math.round(w.avgMinC)}–${Math.round(w.avgMaxC)}°C.`);
  }
  const hit = wanted.filter((v) => placeVibes.includes(v));
  if (hit.length) out.push(`Matches: ${hit.join(', ')}.`);
  return out;
}
