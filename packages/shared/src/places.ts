import { z } from 'zod';

// DATABASE_SCHEMA §Place/§Destination, API_SPECIFICATION §Places & destinations
export const placeProvider = z.enum(['maptiler', 'manual']);
export const placeSource = z.enum(['external_api', 'user_provided']);
export const destinationCategory = z.enum([
  'accommodation',
  'sightseeing',
  'food',
  'transport',
  'activity',
  'other',
]);
export const destinationStatus = z.enum(['suggested', 'shortlisted', 'confirmed', 'rejected']);
export type DestinationCategory = z.infer<typeof destinationCategory>;
export type DestinationStatus = z.infer<typeof destinationStatus>;

export const latitude = z.number().min(-90).max(90);
export const longitude = z.number().min(-180).max(180);

export const placeSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(3).max(200),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  limit: z.coerce.number().int().min(1).max(10).default(6),
});

export interface PlaceResult {
  provider: z.infer<typeof placeProvider>;
  providerPlaceId: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}
export interface PlaceSearchResponse {
  results: PlaceResult[];
  source: 'external_api';
}

export const placeInputSchema = z
  .strictObject({
    provider: placeProvider,
    providerPlaceId: z.string().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(200),
    address: z.string().trim().max(500).optional(),
    latitude,
    longitude,
  })
  .refine((p) => p.provider === 'manual' || !!p.providerPlaceId, {
    path: ['providerPlaceId'],
    message: 'Required for provider places',
  });

const isoDate = z.iso.date();
const money = z.int().min(0).max(1_000_000_000_000);

export const createDestinationSchema = z
  .strictObject({
    place: placeInputSchema,
    title: z.string().trim().min(1).max(120),
    category: destinationCategory,
    description: z.string().trim().max(2000).optional(),
    estimatedCostMinor: money.optional(),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    notes: z.string().trim().max(2000).optional(),
    alternativeToId: z.uuid().optional(),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after the start date',
  });
export type CreateDestinationInput = z.infer<typeof createDestinationSchema>;

export const updateDestinationSchema = z.strictObject({
  version: z.int().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  category: destinationCategory.optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  estimatedCostMinor: money.nullable().optional(),
  startDate: isoDate.nullable().optional(),
  endDate: isoDate.nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: destinationStatus.optional(),
  alternativeToId: z.uuid().nullable().optional(),
});
export type UpdateDestinationInput = z.infer<typeof updateDestinationSchema>;

export const listDestinationsQuerySchema = z.strictObject({
  status: destinationStatus.optional(),
  category: destinationCategory.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.uuid().optional(),
});

export interface Place {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  provider: z.infer<typeof placeProvider>;
  source: z.infer<typeof placeSource>;
}

export interface Destination {
  id: string;
  title: string;
  category: DestinationCategory;
  description: string | null;
  estimatedCostMinor: number | null;
  currency: string | null;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  status: DestinationStatus;
  alternativeToId: string | null;
  suggestedByMemberId: string;
  confirmedByMemberId: string | null;
  confirmedAt: string | null;
  version: number;
  createdAt: string;
  place: Place;
}
