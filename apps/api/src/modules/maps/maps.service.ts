import type { PlaceResult } from '@rendezvous/shared';
import { config } from '../../lib/config.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { maptilerProvider } from './maptiler.provider.js';
import { ProviderError, type GeocodingProvider } from './maps.types.js';

const CACHE_TTL_MS = 24 * 60 * 60_000;
const CACHE_MAX = 500;
const BREAKER_THRESHOLD = 5;
const BREAKER_OPEN_MS = 30_000;

/** Wraps a provider with one retry, a circuit-breaker-lite and a small in-memory cache (SYSTEM_ARCHITECTURE §External integrations). */
export function createMapsService(provider: GeocodingProvider | null, now = () => Date.now()) {
  // shortcut: per-process cache; move to Redis if we run more than one instance.
  const cache = new Map<string, { at: number; results: PlaceResult[] }>();
  let failures = 0;
  let openUntil = 0;
  const unavailable = () =>
    new AppError('PROVIDER_UNAVAILABLE', 'Place search is unavailable right now');

  async function call(fn: () => Promise<PlaceResult[]>) {
    if (now() < openUntil) throw unavailable();
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fn();
        failures = 0;
        return r;
      } catch (err) {
        const retryable = err instanceof ProviderError && err.retryable;
        if (retryable && attempt < 2) continue;
        if (++failures >= BREAKER_THRESHOLD) openUntil = now() + BREAKER_OPEN_MS;
        logger.warn(
          { err: (err as Error).message, provider: provider?.name, failures },
          'geocoding failed',
        );
        throw unavailable();
      }
    }
  }

  return {
    async search(q: string, limit: number, near?: { lat: number; lng: number }) {
      if (!provider) throw unavailable();
      const key = JSON.stringify([q.toLowerCase(), limit, near?.lat, near?.lng]);
      const hit = cache.get(key);
      if (hit && now() - hit.at < CACHE_TTL_MS) return hit.results;
      const results = await call(() => provider.search(q, { limit, near }));
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(key, { at: now(), results });
      return results;
    },
  };
}

export const mapsService = createMapsService(
  config.MAPTILER_API_KEY ? maptilerProvider(config.MAPTILER_API_KEY) : null,
);
