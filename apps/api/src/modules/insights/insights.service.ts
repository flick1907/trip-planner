import type {
  DateInsights,
  OffbeatSpots,
  PlaceInsights,
  PlaceInsightsQuery,
} from '@rendezvous/shared';
import {
  crowdAndPrice,
  demandIndex,
  highlights,
  monthlySeries,
  pastWindows,
  summariseWeather,
} from './insights.model.js';
import {
  isLongWeekend,
  OFFBEAT_MAX_SHARE,
  OFFBEAT_MIN_VIEWS_60D,
  offbeatSpots,
  TRAVEL_FESTIVALS,
} from './insights.model.js';
import * as src from './insights.sources.js';

const MAX_WINDOW_DAYS = 60;

export const insightsService = {
  /** D-031: quieter notable places around a location. External failure → empty list (never guessed). */
  async offbeat(q: { name: string; lat: number; lng: number }): Promise<OffbeatSpots> {
    const [article, pages] = await Promise.all([
      src.wikiArticle(q.name, q.lat, q.lng).catch(() => null),
      src.nearbyPages(q.lat, q.lng).catch(() => null),
    ]);
    const r = pages
      ? offbeatSpots(pages, { lat: q.lat, lng: q.lng, article })
      : { leader: null, spots: [] };
    return {
      ...r,
      thresholds: {
        minViews60d: OFFBEAT_MIN_VIEWS_60D,
        maxShareOfLeader: OFFBEAT_MAX_SHARE,
        radiusKm: 10,
      },
      provenance: 'calculated',
    };
  },

  async forPlace(
    q: PlaceInsightsQuery,
    today = new Date().toISOString().slice(0, 10),
  ): Promise<PlaceInsights> {
    const nights = Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 86_400_000);
    // Long windows dilute every signal; score the first MAX_WINDOW_DAYS.
    const end =
      nights > MAX_WINDOW_DAYS
        ? new Date(Date.parse(q.startDate) + MAX_WINDOW_DAYS * 86_400_000)
            .toISOString()
            .slice(0, 10)
        : q.endDate;
    const windows = pastWindows(q.startDate, end, today);

    const [country, article, wx] = await Promise.all([
      src.countryCode(q.lat, q.lng),
      src.wikiArticle(q.name, q.lat, q.lng),
      Promise.all(windows.map((w) => src.weather(q.lat, q.lng, w.start, w.end))),
    ]);
    const oldest = windows.at(-1);
    const [hols, views, summary] = await Promise.all([
      country ? src.holidays(country, q.startDate, end) : null,
      article && oldest
        ? src.pageViews(
            article,
            new Date(Date.parse(oldest.start) - 380 * 86_400_000).toISOString().slice(0, 10),
            today,
          )
        : null,
      article ? src.wikiSummary(article).catch(() => null) : null,
    ]);

    const d = views ? demandIndex(views, windows) : null;
    const demand = d && article ? { ...d, article, series: monthlySeries(views!) } : null;
    const weather = summariseWeather(wx.filter((w) => w !== null));
    const { crowd, price } = crowdAndPrice(demand?.index ?? null, hols);
    const base = {
      window: { startDate: q.startDate, endDate: q.endDate, nights },
      countryCode: country,
      holidays: hols,
      demand,
      weather,
      crowd,
      price,
    };

    const sources = [
      ...(hols
        ? [{ name: 'Calendarific (public holidays)', url: 'https://calendarific.com' }]
        : []),
      ...(demand
        ? [
            {
              name: `Wikipedia page views: ${demand.article}`,
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(demand.article.replaceAll(' ', '_'))}`,
            },
          ]
        : []),
      ...(weather
        ? [{ name: 'Open-Meteo historical weather', url: 'https://open-meteo.com' }]
        : []),
    ];
    const image =
      summary?.image && summary.page
        ? { url: summary.image.source, sourceUrl: summary.page }
        : null;
    return {
      ...base,
      highlights: highlights(base, q.name),
      image,
      sources,
      provenance: 'calculated',
    };
  },

  /** Tips for a date window in a country (create-trip form). Calendarific only; null holidays if unavailable. */
  async forDates(q: {
    country: string;
    startDate: string;
    endDate: string;
  }): Promise<DateInsights> {
    const nights = Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 86_400_000);
    let weekendDays = 0;
    for (let t = Date.parse(q.startDate); t <= Date.parse(q.endDate); t += 86_400_000) {
      const d = new Date(t).getUTCDay();
      if (d === 0 || d === 6) weekendDays++;
    }
    const hols = nights <= 90 ? await src.holidays(q.country, q.startDate, q.endDate) : null;
    const festiveNames = (hols ?? [])
      .filter((h) => TRAVEL_FESTIVALS.test(h.name))
      .map((h) => h.name);
    const tips: string[] = [];
    if (festiveNames.length)
      tips.push(
        `${festiveNames.slice(0, 3).join(', ')} ${festiveNames.length === 1 ? 'falls' : 'fall'} in these dates — peak travel: book stays and transport early.`,
      );
    if ((hols ?? []).some(isLongWeekend))
      tips.push('A public holiday makes a long weekend — expect busy roads and fuller trains.');
    if (weekendDays === 0 && nights >= 2)
      tips.push('Weekdays only — usually quieter and cheaper than weekends.');
    if (nights >= 1 && nights <= 2)
      tips.push('A short trip: pick one base to avoid losing time to transfers.');
    return {
      nights,
      weekendDays,
      holidays: hols,
      festive: festiveNames.length > 0,
      tips,
      provenance: 'calculated',
    };
  },
};
