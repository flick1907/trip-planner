import type { PlaceResult } from '@rendezvous/shared';
import { z } from 'zod';
import { ProviderError, type GeocodingProvider } from './maps.types.js';

// Validate the provider response instead of trusting it (malformed → provider error, never invented data).
const featureSchema = z.object({
  id: z.string(),
  text: z.string(),
  place_name: z.string().optional(),
  center: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
});
const responseSchema = z.object({ features: z.array(z.unknown()) });

export function maptilerProvider(
  apiKey: string,
  baseUrl = 'https://api.maptiler.com',
): GeocodingProvider {
  return {
    name: 'maptiler',
    async search(q, { limit, near }) {
      const url = new URL(`${baseUrl}/geocoding/${encodeURIComponent(q)}.json`);
      url.searchParams.set('key', apiKey);
      url.searchParams.set('limit', String(limit));
      if (near) url.searchParams.set('proximity', `${near.lng},${near.lat}`);

      let res: Response;
      try {
        res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      } catch (err) {
        throw new ProviderError(`maptiler unreachable: ${(err as Error).name}`, true);
      }
      if (res.status === 429) throw new ProviderError('maptiler rate limited', false);
      if (!res.ok) throw new ProviderError(`maptiler ${res.status}`, res.status >= 500);

      const body = responseSchema.safeParse(await res.json().catch(() => null));
      if (!body.success) throw new ProviderError('maptiler malformed response', false);
      return body.data.features.flatMap((f): PlaceResult[] => {
        const p = featureSchema.safeParse(f);
        if (!p.success) return []; // skip malformed features rather than guess
        const [lng, lat] = p.data.center;
        return [
          {
            provider: 'maptiler',
            providerPlaceId: p.data.id,
            name: p.data.text,
            address: p.data.place_name ?? null,
            latitude: Math.round(lat * 1e6) / 1e6,
            longitude: Math.round(lng * 1e6) / 1e6,
          },
        ];
      });
    },
  };
}
