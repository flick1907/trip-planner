import type { CrowdLevel, InsightHoliday, PlaceInsights } from '@rendezvous/shared';

// Pure scoring for trip-timing insights (D-026). No I/O: inputs come from insights.sources.ts.
const DAY = 86_400_000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const round = (n: number, step: number) => Number((Math.round(n / step) * step).toFixed(2));
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : NaN;
};

/** The trip window moved back `years` years (same month/day). */
export function shiftWindow(start: string, end: string, years: number) {
  const f = (s: string) => {
    const d = toDate(s);
    d.setUTCFullYear(d.getUTCFullYear() - years);
    return iso(d);
  };
  return { start: f(start), end: f(end) };
}

/** Past same-calendar windows that are fully over by `today`, newest first, at most `max`. */
export function pastWindows(start: string, end: string, today: string, max = 2) {
  const out: { start: string; end: string }[] = [];
  for (let y = 1; out.length < max && y <= max + 2; y++) {
    const w = shiftWindow(start, end, y);
    if (w.end < today) out.push(w);
  }
  return out;
}

export type DailyViews = { date: string; views: number }[];
// Research happens before travel: count the 14 days leading in as well as the window itself.
const LEAD_DAYS = 14;
const MIN_MEDIAN_VIEWS = 20; // below this, page views are noise, not a demand signal

export function demandIndex(views: DailyViews, windows: { start: string; end: string }[]) {
  const ratios: number[] = [];
  for (const w of windows) {
    const from = iso(new Date(toDate(w.start).getTime() - LEAD_DAYS * DAY));
    const yearBefore = iso(new Date(toDate(w.end).getTime() - 365 * DAY));
    const inWin = views.filter((v) => v.date >= from && v.date <= w.end).map((v) => v.views);
    const baseline = median(
      views.filter((v) => v.date > yearBefore && v.date <= w.end).map((v) => v.views),
    );
    if (inWin.length < 5 || !(baseline >= MIN_MEDIAN_VIEWS)) continue;
    ratios.push(mean(inWin) / baseline);
  }
  return ratios.length ? { index: round(mean(ratios), 0.01), yearsCompared: ratios.length } : null;
}

/** Monthly mean ÷ overall median over the last 12 months of data, for a sparkline. */
export function monthlySeries(views: DailyViews) {
  const last = views.slice(-365);
  const base = median(last.map((v) => v.views));
  if (!(base >= MIN_MEDIAN_VIEWS)) return [];
  const months = new Map<string, number[]>();
  for (const v of last)
    months.set(v.date.slice(0, 7), [...(months.get(v.date.slice(0, 7)) ?? []), v.views]);
  return [...months].map(([m, a]) => ({ label: m, value: round(mean(a) / base, 0.01) }));
}

export type WeatherDaily = { tmax: number[]; tmin: number[]; precip: number[]; snow: number[] };
export function summariseWeather(years: WeatherDaily[]) {
  const all = years.filter((y) => y.tmax.length > 0);
  if (!all.length) return null;
  const flat = (k: keyof WeatherDaily) =>
    all.flatMap((y) => y[k]).filter((n) => Number.isFinite(n));
  const share = (a: number[], min: number) =>
    round(a.filter((n) => n >= min).length / Math.max(a.length, 1), 0.01);
  return {
    yearsCompared: all.length,
    avgMaxC: round(mean(flat('tmax')), 0.1),
    avgMinC: round(mean(flat('tmin')), 0.1),
    wetDayShare: share(flat('precip'), 1),
    snowDayShare: share(flat('snow'), 0.5),
  };
}

/**
 * Model parameter (D-026), not data: festivals known to trigger leisure travel. Page views barely move
 * for holiday trips, so these carry the festive-season signal. Matched against provider holiday names.
 */
export const TRAVEL_FESTIVALS =
  /new year|christmas|diwali|deepavali|holi\b|durga puja|dussehra|navratri|eid|onam|pongal|sankranti|easter|thanksgiving|golden week/i;

export function isLongWeekend(h: InsightHoliday) {
  const dow = toDate(h.date).getUTCDay(); // Fri/Mon holidays bridge into a weekend
  return h.major && (dow === 1 || dow === 5);
}

/**
 * Crowd score: 1 = a typical week. Demand index (or 1 when unknown) plus bumps for major public holidays,
 * travel festivals and long weekends in the window. Price is a relative level derived from it.
 */
export function crowdAndPrice(demand: number | null, holidays: InsightHoliday[] | null) {
  const hs = holidays ?? [];
  const major = hs.filter((h) => h.major).length;
  const festive = new Set(hs.filter((h) => TRAVEL_FESTIVALS.test(h.name)).map((h) => h.date)).size;
  const longWknd = hs.some(isLongWeekend) ? 1 : 0;
  const score = round(
    (demand ?? 1) + Math.min(major, 2) * 0.15 + Math.min(festive, 2) * 0.25 + longWknd * 0.1,
    0.01,
  );
  const level: CrowdLevel =
    score >= 1.5 ? 'peak' : score >= 1.15 ? 'high' : score >= 0.9 ? 'normal' : 'low';
  const est = score >= 1 ? 1 + 0.9 * (score - 1) : 1 - 0.5 * (1 - score);
  const price = {
    low: round(est * 0.9, 0.05),
    high: round(est * 1.2, 0.05),
    level: (level === 'peak'
      ? 'peak'
      : level === 'high'
        ? 'above'
        : level === 'low'
          ? 'below'
          : 'typical') as PlaceInsights['price']['level'],
  };
  return { crowd: { level, score }, price };
}

export function highlights(
  i: Omit<PlaceInsights, 'highlights' | 'sources' | 'provenance' | 'image'>,
  place: string,
) {
  const out: string[] = [];
  const notable = (i.holidays ?? []).filter((h) => h.major || TRAVEL_FESTIVALS.test(h.name));
  if (notable.length)
    out.push(
      `${notable
        .map((h) => h.name)
        .slice(0, 3)
        .join(
          ', ',
        )} ${notable.length === 1 ? 'falls' : 'fall'} in your dates — a busy travel period.`,
    );
  if ((i.holidays ?? []).some(isLongWeekend))
    out.push('A public holiday creates a long weekend — domestic travel spikes.');
  if (i.demand)
    out.push(
      i.demand.index >= 1.15
        ? `Interest in ${place} runs ${Math.round((i.demand.index - 1) * 100)}% above normal around these dates in past years.`
        : i.demand.index < 0.9
          ? `These dates are quieter than usual for ${place} — about ${Math.round((1 - i.demand.index) * 100)}% below normal interest.`
          : `Interest in ${place} is close to normal for these dates.`,
    );
  if (i.price.level === 'peak' || i.price.level === 'above')
    out.push(
      `Stays typically cost around ${i.price.low}–${i.price.high}× a normal week. Book early.`,
    );
  else if (i.price.level === 'below')
    out.push('Off-peak timing: stays are usually cheaper than average.');
  if (i.weather) {
    if (i.weather.snowDayShare >= 0.2)
      out.push(
        `Snow fell on ${Math.round(i.weather.snowDayShare * 100)}% of these days in past years — roads may close.`,
      );
    else if (i.weather.wetDayShare >= 0.5)
      out.push(
        `Rain or snow on ${Math.round(i.weather.wetDayShare * 100)}% of these days in past years — plan indoor backups.`,
      );
    out.push(`Typically ${Math.round(i.weather.avgMinC)}–${Math.round(i.weather.avgMaxC)}°C.`);
  }
  return out;
}

// Offbeat spots (D-031). Thresholds are model parameters, documented in DECISIONS.
export const OFFBEAT_MIN_VIEWS_60D = 60; // ~1 reader a day: a real, notable place, not a stub
export const OFFBEAT_MAX_SHARE = 0.25; // ≤ 25% of the area's most-read place → off the main trail
const NOT_A_SPOT =
  /\b(school|college|university|hospital|railway station|bus station|airport|constituency|district|tehsil|mandal|block|company|bank|institute|election|cricket|stadium|hotel|airline|politician|actor|film|newspaper|census town|ward|municipal)\b/i;

export function offbeatSpots(
  pages: {
    title: string;
    description: string | null;
    lat: number;
    lng: number;
    views60d: number;
    image: string | null;
  }[],
  centre: { lat: number; lng: number; article: string | null },
) {
  const km = (lat: number, lng: number) =>
    Math.hypot(
      (lat - centre.lat) * 111,
      (lng - centre.lng) * 111 * Math.cos((centre.lat * Math.PI) / 180),
    );
  const spots = pages.filter(
    (p) => p.title !== centre.article && !NOT_A_SPOT.test(`${p.title} ${p.description ?? ''}`),
  );
  const leader = Math.max(0, ...spots.map((p) => p.views60d));
  if (leader === 0) return { leader: null, spots: [] };
  const main = spots.find((p) => p.views60d === leader)!;
  return {
    leader: { title: main.title, views60d: leader },
    spots: spots
      .filter(
        (p) =>
          p !== main &&
          p.views60d >= OFFBEAT_MIN_VIEWS_60D &&
          p.views60d <= leader * OFFBEAT_MAX_SHARE,
      )
      // Photos first (people decide visually), then the quieter the better.
      .sort((a, b) => Number(!!b.image) - Number(!!a.image) || a.views60d - b.views60d)
      .slice(0, 6)
      .map((p) => ({
        title: p.title,
        description: p.description,
        latitude: p.lat,
        longitude: p.lng,
        distanceKm: Math.round(km(p.lat, p.lng) * 10) / 10,
        views60d: p.views60d,
        shareOfLeader: Math.round((p.views60d / leader) * 100) / 100,
        image: p.image,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replaceAll(' ', '_'))}`,
      })),
  };
}
