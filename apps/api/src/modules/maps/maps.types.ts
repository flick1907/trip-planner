import type { PlaceResult } from '@rendezvous/shared';

// MAPS_AND_EXTERNAL_INTEGRATIONS §Provider abstraction. Reverse geocoding and routing arrive with their features.
export interface GeocodingProvider {
  readonly name: 'maptiler';
  search(
    q: string,
    opts: { limit: number; near?: { lat: number; lng: number } },
  ): Promise<PlaceResult[]>;
}

/** Any provider failure (down, slow, quota, malformed) — mapped to 503 PROVIDER_UNAVAILABLE. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}
