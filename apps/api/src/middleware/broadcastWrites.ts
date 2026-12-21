import type { LiveArea } from '@rendezvous/shared';
import type { RequestHandler } from 'express';
import { emitTripChange } from '../modules/realtime/realtime.js';

// First path segment under /trips/:tripId → what changed. Unlisted segments (assistant chat) are private.
const AREA: Record<string, LiveArea> = {
  '': 'trip',
  archive: 'trip',
  members: 'members',
  invitations: 'members',
  'transfer-ownership': 'members',
  destinations: 'destinations',
  itinerary: 'itinerary',
  polls: 'polls',
  expenses: 'money',
  settlements: 'money',
  budget: 'budget',
};

/** D-035: one "trip.changed" per successful trip write, sent after the response (so after commit). */
export const broadcastWrites: RequestHandler = (req, res, next) => {
  const area = AREA[req.path.split('/')[1] ?? ''];
  if (req.method !== 'GET' && area)
    res.on('finish', () => {
      if (res.statusCode >= 400 || !req.member) return;
      // Votes stay unattributed: REST hides voters on anonymous polls.
      const actor = req.path.endsWith('/vote') ? null : req.member.id;
      emitTripChange(req.member.tripId, area, actor);
    });
  next();
};
