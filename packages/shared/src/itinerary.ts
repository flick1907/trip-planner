import { z } from 'zod';
import type { Place } from './places.js';

// DATABASE_SCHEMA §ItineraryDay/§ItineraryItem, API_SPECIFICATION §Itinerary
export const itineraryItemStatus = z.enum(['proposed', 'planned']);
export type ItineraryItemStatus = z.infer<typeof itineraryItemStatus>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM');
const money = z.int().min(0).max(1_000_000_000_000);
const timeOrder = (v: { startTime?: string | null; endTime?: string | null }) =>
  !v.startTime || !v.endTime || v.endTime > v.startTime;
const timeOrderMsg = { path: ['endTime'], message: 'End time must be after the start time' };

export const createItineraryItemSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120),
    destinationId: z.uuid().optional(),
    placeId: z.uuid().optional(),
    startTime: time.optional(),
    endTime: time.optional(),
    durationMinutes: z
      .int()
      .min(1)
      .max(24 * 60)
      .optional(),
    estimatedCostMinor: money.optional(),
    notes: z.string().trim().max(2000).optional(),
    afterItemId: z.uuid().optional(),
  })
  .refine(timeOrder, timeOrderMsg);
export type CreateItineraryItemInput = z.infer<typeof createItineraryItemSchema>;

export const updateItineraryItemSchema = z
  .strictObject({
    version: z.int().min(1),
    title: z.string().trim().min(1).max(120).optional(),
    startTime: time.nullable().optional(),
    endTime: time.nullable().optional(),
    durationMinutes: z
      .int()
      .min(1)
      .max(24 * 60)
      .nullable()
      .optional(),
    estimatedCostMinor: money.nullable().optional(),
    includeInBudget: z.boolean().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    status: itineraryItemStatus.optional(),
  })
  .refine(timeOrder, timeOrderMsg);
export type UpdateItineraryItemInput = z.infer<typeof updateItineraryItemSchema>;

export const moveItineraryItemSchema = z.strictObject({
  toDate: z.iso.date(),
  afterItemId: z.uuid().optional(),
  beforeItemId: z.uuid().optional(),
  version: z.int().min(1),
});
export type MoveItineraryItemInput = z.infer<typeof moveItineraryItemSchema>;

export const deleteItineraryItemQuerySchema = z.strictObject({
  version: z.coerce.number().int().min(1),
});
export const itineraryDateParamSchema = z.iso.date();

export interface ItineraryItem {
  id: string;
  date: string;
  title: string;
  destinationId: string | null;
  place: Place | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  position: string;
  estimatedCostMinor: number | null;
  currency: string | null;
  includeInBudget: boolean;
  status: ItineraryItemStatus;
  notes: string | null;
  version: number;
  createdByMemberId: string;
  updatedAt: string;
}

export interface ItineraryDay {
  date: string;
  dayNumber: number;
  notes: string | null;
  items: ItineraryItem[];
}

export interface Itinerary {
  days: ItineraryDay[];
  canEdit: boolean;
}
