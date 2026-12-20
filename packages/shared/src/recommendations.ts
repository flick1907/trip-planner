import { z } from 'zod';
import type { CrowdLevel, InsightHoliday } from './insights.js';

// D-029 India-first, date-driven recommendations. Every number is `calculated` from public data.
export const recommendationVibe = z.enum([
  'beach',
  'mountains',
  'snow',
  'heritage',
  'spiritual',
  'nature',
  'wildlife',
  'adventure',
  'desert',
  'food',
  'nightlife',
]);
export type RecommendationVibe = z.infer<typeof recommendationVibe>;

export const recommendationsQuerySchema = z
  .strictObject({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    vibes: z
      .string()
      .optional()
      .transform((s) => (s ? s.split(',').filter(Boolean) : []))
      .pipe(z.array(recommendationVibe).max(5)),
    limit: z.coerce.number().int().min(1).max(20).default(12),
  })
  .refine((q) => q.endDate > q.startDate, {
    path: ['endDate'],
    message: 'End date must be after the start date',
  })
  .refine((q) => (Date.parse(q.endDate) - Date.parse(q.startDate)) / 86_400_000 <= 90, {
    path: ['endDate'],
    message: 'At most 90 days',
  });

export interface RecommendedPlace {
  id: string;
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  vibes: RecommendationVibe[];
  /** 0–100 match for these dates and vibes. */
  score: number;
  image: { url: string; width: number; height: number; credit: string; sourceUrl: string } | null;
  blurb: string | null;
  season: { index: number; label: 'off-season' | 'shoulder' | 'in season' | 'peak' } | null;
  weather: { avgMinC: number; avgMaxC: number; wetDayShare: number; snowDayShare: number } | null;
  crowd: CrowdLevel;
  price: { low: number; high: number };
  reasons: string[];
  /** Demand by calendar month (Jan..Dec) relative to the yearly median; null if traffic is too thin. */
  trend: number[] | null;
  /** How much real data backs this score. */
  evidence: { viewDays: number; weatherDays: number };
}

export interface Recommendations {
  window: { startDate: string; endDate: string; nights: number };
  holidays: InsightHoliday[] | null;
  places: RecommendedPlace[];
  /** Places considered vs. shown after thresholds (score, evidence). */
  considered: number;
  thresholds: { minScore: number; minWeatherDays: number };
  provenance: 'calculated';
}

export interface RecommendationBrief {
  headline: string;
  summary: string;
  picks: { id: string; why: string }[];
  provenance: 'ai_generated';
}
