import type { FinalItinerary } from '@rendezvous/shared';
import { clock } from '../../lib/clock.js';
import { toTripDto } from '../../lib/dto.js';
import type { TripActor } from '../../lib/actor.js';
import { destinationsService } from '../destinations/destinations.service.js';
import { itineraryService } from '../itinerary/itinerary.service.js';
import { pollsService } from '../polls/polls.service.js';
import { composeFinal } from './final.model.js';

export const finalService = {
  async get(ctx: TripActor): Promise<FinalItinerary> {
    const [itinerary, confirmed, polls] = await Promise.all([
      itineraryService.get(ctx),
      // shortcut: first 100 confirmed destinations; page through if trips grow past that
      destinationsService.list(ctx, { status: 'confirmed', limit: 100 }),
      pollsService.list(ctx),
    ]);
    return composeFinal(toTripDto(ctx.member.trip), itinerary, confirmed.data, polls, clock.now());
  },
};
