import type {
  RecommendationBrief,
  Recommendations,
  RecommendationVibe,
  RecommendedPlace,
} from '@rendezvous/shared';
import { z } from 'zod';
import { today } from '../../lib/clock.js';
import { generateJson, geminiAvailable } from '../../lib/gemini.js';
import { crowdAndPrice, summariseWeather } from '../insights/insights.model.js';
import {
  cached,
  holidays,
  pageViews,
  weatherHistory,
  wikiSummary,
} from '../insights/insights.sources.js';
import { INDIA, type CatalogPlace } from './catalog.js';
import {
  comfort,
  inWindow,
  MIN_SCORE,
  MIN_WEATHER_DAYS,
  monthlyProfile,
  reasons,
  score,
  seasonIndex,
  seasonLabel,
  toWeatherDaily,
  vibeMatch,
} from './recommendations.model.js';

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Run async work with at most `n` in flight (be polite to free public APIs). */
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]!);
      }
    }),
  );
  return out;
}

/** History windows are anchored to the 1st of the month so cache keys stay stable for weeks. */
function historyRange() {
  const t = new Date(`${today().slice(0, 7)}-01T00:00:00Z`).getTime();
  return { from: iso(t - 730 * DAY), to: iso(t - DAY) };
}

async function signals(p: CatalogPlace) {
  const { from, to } = historyRange();
  const [views, weather, summary] = await Promise.all([
    pageViews(p.article, from, to),
    weatherHistory(p.lat, p.lng, from, to),
    wikiSummary(p.article),
  ]);
  return { p, views, weather, summary };
}

export const recommendationsService = {
  /** Background warm-up: one place at a time with pauses (Wikimedia/Open-Meteo rate limits). */
  async warm() {
    for (const p of INDIA) {
      await signals(p);
      await new Promise((r) => setTimeout(r, 400));
    }
  },

  async forDates(q: {
    startDate: string;
    endDate: string;
    vibes: RecommendationVibe[];
    limit: number;
  }): Promise<Recommendations> {
    const nights = Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / DAY);
    // Score the first 30 days of long trips: seasons shift within a month or two.
    const end = nights > 30 ? iso(Date.parse(q.startDate) + 30 * DAY) : q.endDate;
    // Answer within ~4s: score what's ready; slow/throttled sources keep filling the cache in the background.
    const ready = new Map<string, Awaited<ReturnType<typeof signals>>>();
    const work = pool(INDIA, 2, async (p) => void ready.set(p.id, await signals(p)));
    const [, hols] = await Promise.all([
      Promise.race([work, new Promise((r) => setTimeout(r, 4_000))]),
      holidays('IN', q.startDate, end),
    ]);
    const all = INDIA.map(
      (p) => ready.get(p.id) ?? { p, views: null, weather: null, summary: null },
    );

    const places: RecommendedPlace[] = all.map(({ p, views, weather, summary }) => {
      const season = views ? seasonIndex(views, q.startDate, end) : null;
      const wxDays = weather ? inWindow(weather, q.startDate, end) : [];
      const w = wxDays.length ? summariseWeather([toWeatherDaily(wxDays)]) : null;
      const wx = w && {
        avgMinC: w.avgMinC,
        avgMaxC: w.avgMaxC,
        wetDayShare: w.wetDayShare,
        snowDayShare: w.snowDayShare,
      };
      const { crowd, price } = crowdAndPrice(season, hols);
      return {
        id: p.id,
        name: p.name,
        state: p.state,
        latitude: p.lat,
        longitude: p.lng,
        vibes: p.vibes,
        score: score(season, comfort(wx, q.vibes), vibeMatch(p.vibes, q.vibes)),
        image: summary?.image
          ? {
              url: summary.image.source,
              width: summary.image.width,
              height: summary.image.height,
              credit: 'Wikimedia Commons',
              sourceUrl: summary.page ?? 'https://commons.wikimedia.org',
            }
          : null,
        blurb: summary?.extract
          ? summary.extract
              .split(/(?<=\.)\s/)
              .slice(0, 2)
              .join(' ')
          : null,
        season: season === null ? null : { index: season, label: seasonLabel(season) },
        weather: wx,
        crowd: crowd.level,
        price: { low: price.low, high: price.high },
        reasons: reasons(p, season, wx, q.vibes, p.vibes),
        trend: views ? monthlyProfile(views) : null,
        evidence: {
          viewDays: views ? inWindow(views, q.startDate, end).length : 0,
          weatherDays: wxDays.length,
        },
      };
    });
    // Thresholds: no weather evidence or a weak score → not recommended (never padded with guesses).
    const shown = places.filter(
      (p) => p.evidence.weatherDays >= MIN_WEATHER_DAYS && p.score >= MIN_SCORE,
    );
    shown.sort((a, b) => b.score - a.score);
    return {
      window: { startDate: q.startDate, endDate: q.endDate, nights },
      holidays: hols,
      places: shown.slice(0, q.limit),
      considered: places.length,
      thresholds: { minScore: MIN_SCORE, minWeatherDays: MIN_WEATHER_DAYS },
      provenance: 'calculated',
    };
  },

  /** Gemini editorial over the computed shortlist. Shared cache (not per user) protects the free tier. */
  async brief(q: {
    startDate: string;
    endDate: string;
    vibes: RecommendationVibe[];
  }): Promise<RecommendationBrief | null> {
    if (!geminiAvailable()) return null;
    const recs = await this.forDates({ ...q, limit: 6 });
    const key = `brief:${q.startDate}:${q.endDate}:${[...q.vibes].sort().join(',')}`;
    return cached(key, 24 * 3_600_000, async () => {
      const facts = recs.places
        .map(
          (p) =>
            `${p.id} | ${p.name}, ${p.state} | score ${p.score} | ${p.season?.label ?? 'season unknown'} | ${p.weather ? `${Math.round(p.weather.avgMinC)}–${Math.round(p.weather.avgMaxC)}°C, wet ${Math.round(p.weather.wetDayShare * 100)}%, snow ${Math.round(p.weather.snowDayShare * 100)}%` : 'no weather'} | crowds ${p.crowd}`,
        )
        .join('\n');
      const raw = await generateJson({
        system:
          'You are a travel editor for trips within India. Using ONLY the facts given, write a short, vivid brief. Never invent prices, events or bookings. Keep it under 90 words overall.',
        turns: [
          {
            role: 'user',
            parts: [
              {
                text: `Trip dates ${q.startDate} to ${q.endDate}${q.vibes.length ? `, wants: ${q.vibes.join(', ')}` : ''}. Holidays: ${(recs.holidays ?? []).map((h) => h.name).join(', ') || 'none'}.\nShortlist (id | place | score | season | weather | crowds):\n${facts}`,
              },
            ],
          },
        ],
        schema: {
          type: 'OBJECT',
          properties: {
            headline: { type: 'STRING', description: 'Max 8 words' },
            summary: { type: 'STRING', description: '2 sentences' },
            picks: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  id: { type: 'STRING' },
                  why: { type: 'STRING', description: 'Max 18 words' },
                },
                required: ['id', 'why'],
              },
            },
          },
          required: ['headline', 'summary', 'picks'],
        },
        maxOutputTokens: 500,
        temperature: 0.7,
      }).catch(() => null);
      const ids = new Set(recs.places.map((p) => p.id));
      const out = z
        .object({
          headline: z.string().max(120),
          summary: z.string().max(600),
          picks: z.array(z.object({ id: z.string(), why: z.string().max(240) })).max(6),
        })
        .safeParse(raw);
      return out.success
        ? {
            ...out.data,
            picks: out.data.picks.filter((p) => ids.has(p.id)),
            provenance: 'ai_generated' as const,
          }
        : null;
    });
  },
};
