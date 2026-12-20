import type { InsightHoliday } from '@rendezvous/shared';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { config } from '../../lib/config.js';
import type { DailyViews, WeatherDaily } from './insights.model.js';

// Free public sources (D-026). Each returns null on any failure so one outage never blanks the card.
const UA = { 'User-Agent': 'rendezvous-trip-planner/0.1 (insights)' }; // Wikimedia requires a UA
const TIMEOUT = 6_000;

// shortcut: in-process TTL cache, persisted to a git-ignored file outside tests so restarts don't re-hit
// rate-limited public APIs. Move to Redis when we run more than one instance.
const CACHE_FILE = new URL('../../../.cache/external.json', import.meta.url);
const persist = config.NODE_ENV !== 'test';
const cache = new Map<string, { at: number; ttl: number; value: unknown }>(
  persist && existsSync(CACHE_FILE)
    ? (JSON.parse(readFileSync(CACHE_FILE, 'utf8')) as [
        string,
        { at: number; ttl: number; value: unknown },
      ][])
    : [],
);
let saveTimer: NodeJS.Timeout | undefined;
const save = () => {
  if (!persist || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    const live = [...cache].filter(([, v]) => v.value !== null && Date.now() - v.at < v.ttl);
    mkdirSync(new URL('.', CACHE_FILE), { recursive: true });
    writeFileSync(CACHE_FILE, JSON.stringify(live));
  }, 2_000);
  saveTimer.unref();
};
export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T | null>,
): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value as T | null;
  const value = await load().catch(() => null);
  if (cache.size > 5000) cache.delete(cache.keys().next().value!);
  // Failures are cached briefly so a dead provider isn't hammered.
  cache.set(key, { at: Date.now(), ttl: value === null ? 5 * 60_000 : ttlMs, value });
  if (value !== null) save();
  return value;
}
async function getJson(
  url: string | URL,
  headers: Record<string, string> = {},
  attempt = 0,
): Promise<unknown> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT) });
  // Free APIs throttle bursts: one polite retry on 429/5xx.
  if ((res.status === 429 || res.status >= 500) && attempt < 2) {
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    return getJson(url, headers, attempt + 1);
  }
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json() as Promise<unknown>;
}

export function countryCode(lat: number, lng: number) {
  const key = config.MAPTILER_API_KEY;
  if (!key) return Promise.resolve(null);
  return cached(`cc:${lat.toFixed(2)},${lng.toFixed(2)}`, 30 * 86_400_000, async () => {
    const body = z
      .object({
        features: z.array(
          z.object({ properties: z.object({ country_code: z.string().length(2) }) }),
        ),
      })
      .parse(
        await getJson(
          `https://api.maptiler.com/geocoding/${lng},${lat}.json?types=country&key=${key}`,
        ),
      );
    return body.features[0]?.properties.country_code.toUpperCase() ?? null;
  });
}

const holidaySchema = z.object({
  response: z.object({
    holidays: z.array(
      z.object({
        name: z.string(),
        type: z.array(z.string()),
        date: z.object({ iso: z.string() }),
        locations: z.string(),
      }),
    ),
  }),
});
export async function holidays(
  country: string,
  start: string,
  end: string,
): Promise<InsightHoliday[] | null> {
  const key = config.CALENDARIFIC_API_KEY;
  if (!key) return null;
  const years = [...new Set([start.slice(0, 4), end.slice(0, 4)])];
  const lists = await Promise.all(
    years.map((y) =>
      cached(`hol:${country}:${y}`, 7 * 86_400_000, async () => {
        const url = `https://calendarific.com/api/v2/holidays?api_key=${key}&country=${country}&year=${y}`;
        return holidaySchema.parse(await getJson(url)).response.holidays;
      }),
    ),
  );
  if (lists.some((l) => l === null)) return null;
  const seen = new Set<string>();
  return (
    lists
      .flatMap((l) => l!)
      .filter((h) => h.date.iso.slice(0, 10) >= start && h.date.iso.slice(0, 10) <= end)
      // State-only holidays would need the place's state; leave them out rather than mislabel.
      .filter(
        (h) =>
          !h.type.some((t) => /local|season/i.test(t)) &&
          (h.locations === 'All' || /national|gazetted/i.test(h.type.join())),
      )
      .map((h) => ({
        name: h.name,
        date: h.date.iso.slice(0, 10),
        type: h.type.join(', '),
        major: h.type.some((t) => /national|gazetted/i.test(t)),
      }))
      .filter((h) => (seen.has(h.name + h.date) ? false : (seen.add(h.name + h.date), true)))
  );
}

/** Nearest English Wikipedia article (within 40 km) to the place, by search rank then distance. */
export function wikiArticle(name: string, lat: number, lng: number) {
  return cached(`wiki:${name}:${lat.toFixed(2)},${lng.toFixed(2)}`, 7 * 86_400_000, async () => {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
      action: 'query',
      generator: 'search',
      gsrsearch: name,
      gsrlimit: '6',
      prop: 'coordinates',
      redirects: '1',
      format: 'json',
      formatversion: '2',
    }).forEach(([k, v]) => url.searchParams.set(k, v));
    const pages =
      z
        .object({
          query: z
            .object({
              pages: z.array(
                z.object({
                  title: z.string(),
                  index: z.number(),
                  coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
                }),
              ),
            })
            .optional(),
        })
        .parse(await getJson(url, UA)).query?.pages ?? [];
    const km = (a: number, b: number) =>
      Math.hypot((a - lat) * 111, (b - lng) * 111 * Math.cos((lat * Math.PI) / 180));
    const near = pages
      .filter((p) => p.coordinates?.[0] && km(p.coordinates[0].lat, p.coordinates[0].lon) <= 40)
      .sort((a, b) => a.index - b.index);
    return near[0]?.title ?? null;
  });
}

export function pageViews(article: string, from: string, to: string): Promise<DailyViews | null> {
  const f = (d: string) => d.replaceAll('-', '');
  return cached(`pv:${article}:${from}:${to}`, 7 * 86_400_000, async () => {
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(article.replaceAll(' ', '_'))}/daily/${f(from)}/${f(to)}`;
    const body = z
      .object({ items: z.array(z.object({ timestamp: z.string(), views: z.number() })) })
      .parse(await getJson(url, UA));
    return body.items.map((i) => ({
      date: `${i.timestamp.slice(0, 4)}-${i.timestamp.slice(4, 6)}-${i.timestamp.slice(6, 8)}`,
      views: i.views,
    }));
  });
}

export function weather(
  lat: number,
  lng: number,
  start: string,
  end: string,
): Promise<WeatherDaily | null> {
  return cached(
    `wx:${lat.toFixed(2)},${lng.toFixed(2)}:${start}:${end}`,
    30 * 86_400_000,
    async () => {
      const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${start}&end_date=${end}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum&timezone=UTC`;
      const nums = z
        .array(z.number().nullable())
        .transform((a) => a.filter((n): n is number => n !== null));
      const d = z
        .object({
          daily: z.object({
            temperature_2m_max: nums,
            temperature_2m_min: nums,
            precipitation_sum: nums,
            snowfall_sum: nums,
          }),
        })
        .parse(await getJson(url)).daily;
      return {
        tmax: d.temperature_2m_max,
        tmin: d.temperature_2m_min,
        precip: d.precipitation_sum,
        snow: d.snowfall_sum,
      };
    },
  );
}

/** Lead photo + intro of a Wikipedia article (CC BY-SA text; image licences per Wikimedia Commons). */
export function wikiSummary(article: string) {
  return cached(`sum:${article}`, 30 * 86_400_000, async () => {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(article.replaceAll(' ', '_'))}`;
    const b = z
      .object({
        extract: z.string().optional(),
        originalimage: z
          .object({ source: z.string().url(), width: z.number(), height: z.number() })
          .optional(),
        thumbnail: z
          .object({ source: z.string().url(), width: z.number(), height: z.number() })
          .optional(),
        content_urls: z.object({ desktop: z.object({ page: z.string().url() }) }).optional(),
      })
      .parse(await getJson(url, UA));
    // A ~960px rendition: sharp on cards without shipping multi-MB originals.
    const img = b.thumbnail && {
      ...b.thumbnail,
      source: b.thumbnail.source.replace(/\/(\d+)px-/, '/960px-'),
      width: 960,
      height: Math.round((b.thumbnail.height / b.thumbnail.width) * 960),
    };
    return {
      extract: b.extract ?? null,
      image: img ?? null,
      page: b.content_urls?.desktop.page ?? null,
    };
  });
}

/** Two years of daily weather ending `end` (one call per place; cached a month). */
export function weatherHistory(lat: number, lng: number, start: string, end: string) {
  return cached(
    `wxh:${lat.toFixed(2)},${lng.toFixed(2)}:${start}:${end}`,
    30 * 86_400_000,
    async () => {
      const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}&start_date=${start}&end_date=${end}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum&timezone=UTC`;
      const d = z
        .object({
          daily: z.object({
            time: z.array(z.string()),
            temperature_2m_max: z.array(z.number().nullable()),
            temperature_2m_min: z.array(z.number().nullable()),
            precipitation_sum: z.array(z.number().nullable()),
            snowfall_sum: z.array(z.number().nullable()),
          }),
        })
        .parse(await getJson(url)).daily;
      return d.time.flatMap((date, i) => {
        const [tmax, tmin, precip, snow] = [
          d.temperature_2m_max[i],
          d.temperature_2m_min[i],
          d.precipitation_sum[i],
          d.snowfall_sum[i],
        ];
        return tmax == null || tmin == null
          ? []
          : [{ date, tmax, tmin, precip: precip ?? 0, snow: snow ?? 0 }];
      });
    },
  );
}

export type NearbyPage = {
  title: string;
  description: string | null;
  lat: number;
  lng: number;
  views60d: number;
  image: string | null;
};

/** Notable places within 10 km (Wikipedia geosearch) with 60-day traffic, photo and description — one call. */
export function nearbyPages(lat: number, lng: number) {
  return cached(`near:${lat.toFixed(3)},${lng.toFixed(3)}`, 7 * 86_400_000, async () => {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
      action: 'query',
      generator: 'geosearch',
      ggscoord: `${lat}|${lng}`,
      ggsradius: '10000',
      ggslimit: '50',
      prop: 'pageviews|pageimages|description|coordinates',
      pvipdays: '60',
      piprop: 'thumbnail',
      pithumbsize: '640',
      pilimit: '50',
      colimit: 'max',
      format: 'json',
      formatversion: '2',
    }).forEach(([k, v]) => url.searchParams.set(k, v));
    const pages =
      z
        .object({
          query: z
            .object({
              pages: z.array(
                z.object({
                  title: z.string(),
                  description: z.string().optional(),
                  coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
                  pageviews: z.record(z.string(), z.number().nullable()).optional(),
                  thumbnail: z.object({ source: z.string().url() }).optional(),
                }),
              ),
            })
            .optional(),
        })
        .parse(await getJson(url, UA)).query?.pages ?? [];
    return pages
      .filter((p) => p.coordinates?.[0])
      .map((p): NearbyPage => ({
        title: p.title,
        description: p.description ?? null,
        lat: p.coordinates![0]!.lat,
        lng: p.coordinates![0]!.lon,
        views60d: Object.values(p.pageviews ?? {}).reduce<number>((a, v) => a + (v ?? 0), 0),
        image: p.thumbnail?.source ?? null,
      }));
  });
}
