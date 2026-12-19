import type { CreateDestinationInput } from '@rendezvous/shared';
import type { Tx } from '../../lib/db.js';
import { uuidv7 } from '../../lib/id.js';
import { mapsService } from '../maps/maps.service.js';
import { placesRepository as repo } from './places.repository.js';

export const placesService = {
  search: (q: string, limit: number, near?: { lat: number; lng: number }) =>
    mapsService.search(q, limit, near),

  /** Manual pins are `user_provided`; provider places are `external_api` (provenance rule). */
  resolve(tx: Tx, p: CreateDestinationInput['place']) {
    const base = {
      id: uuidv7(),
      name: p.name,
      address: p.address ?? null,
      latitude: p.latitude,
      longitude: p.longitude,
    };
    return p.provider === 'manual'
      ? repo.createManual(tx, {
          ...base,
          provider: 'manual',
          providerPlaceId: null,
          source: 'user_provided',
        })
      : repo.upsertProviderPlace(tx, {
          ...base,
          provider: p.provider,
          providerPlaceId: p.providerPlaceId!,
          source: 'external_api',
        });
  },
};
