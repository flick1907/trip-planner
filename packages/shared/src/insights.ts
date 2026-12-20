import { z } from 'zod';

// D-026 (Proposed→approved 2026-12-19): trip-timing insights from free public data. Every number is
// `calculated` from `external_api` inputs; prices are a relative level, never a quote.
export const placeInsightsQuerySchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((q) => q.endDate >= q.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after the start date',
  });
export type PlaceInsightsQuery = z.infer<typeof placeInsightsQuerySchema>;

export type CrowdLevel = 'low' | 'normal' | 'high' | 'peak';

export interface InsightHoliday {
  name: string;
  date: string;
  /** Provider type, e.g. "Gazetted Holiday", "Christian". */
  type: string;
  major: boolean;
}

export interface PlaceInsights {
  window: { startDate: string; endDate: string; nights: number };
  countryCode: string | null;
  holidays: InsightHoliday[] | null;
  demand: {
    /** Interest during this window in past years ÷ typical daily interest. 1 = normal. */
    index: number;
    article: string;
    yearsCompared: number;
    series: { label: string; value: number }[]; // monthly relative interest, for the sparkline
  } | null;
  weather: {
    yearsCompared: number;
    avgMaxC: number;
    avgMinC: number;
    wetDayShare: number; // 0..1
    snowDayShare: number; // 0..1
  } | null;
  crowd: { level: CrowdLevel; score: number };
  price: { low: number; high: number; level: 'below' | 'typical' | 'above' | 'peak' };
  highlights: string[];
  /** Lead photo of the matched Wikipedia article (Wikimedia Commons). */
  image: { url: string; sourceUrl: string } | null;
  sources: { name: string; url: string }[];
  provenance: 'calculated';
}

export const dateInsightsQuerySchema = z
  .strictObject({
    country: z.string().regex(/^[A-Z]{2}$/),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  })
  .refine((q) => q.endDate >= q.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after the start date',
  });

/** Date-only tips for the create-trip form (no place yet). */
export interface DateInsights {
  nights: number;
  weekendDays: number;
  holidays: InsightHoliday[] | null;
  festive: boolean;
  tips: string[];
  provenance: 'calculated';
}

export const offbeatQuerySchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/** D-031: notable places within 10 km that get ≤25% of the area leader's readers (Wikipedia, last 60 days). */
export interface OffbeatSpots {
  leader: { title: string; views60d: number } | null;
  spots: {
    title: string;
    description: string | null;
    latitude: number;
    longitude: number;
    distanceKm: number;
    views60d: number;
    shareOfLeader: number;
    image: string | null;
    url: string;
  }[];
  thresholds: { minViews60d: number; maxShareOfLeader: number; radiusKm: number };
  provenance: 'calculated';
}
