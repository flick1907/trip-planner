import type { Tx } from '../../lib/db.js';

type NewPlace = {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  provider: 'maptiler' | 'manual';
  providerPlaceId: string | null;
  source: 'external_api' | 'user_provided';
};

export const placesRepository = {
  /** Provider places are deduplicated on (provider, provider_place_id); refreshes name/coords. Returns the id. */
  async upsertProviderPlace(tx: Tx, p: NewPlace): Promise<string> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO places (id, name, address, latitude, longitude, provider, provider_place_id, source, fetched_at)
      VALUES (${p.id}::uuid, ${p.name}, ${p.address}, ${p.latitude}, ${p.longitude},
              ${p.provider}::place_provider, ${p.providerPlaceId}, ${p.source}::place_source, now())
      ON CONFLICT (provider, provider_place_id) WHERE provider_place_id IS NOT NULL
      DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address,
                    latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, fetched_at = now()
      RETURNING id`;
    return rows[0]!.id;
  },
  createManual: async (tx: Tx, p: NewPlace) => (await tx.place.create({ data: p })).id,
};
