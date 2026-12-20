import {
  offbeatQuerySchema,
  placeInsightsQuerySchema,
  placeSearchQuerySchema,
  type PlaceSearchResponse,
} from '@rendezvous/shared';
import { insightsService } from '../insights/insights.service.js';
import { Router, type Request, type Response } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { placeSearchLimiter } from '../../middleware/rateLimit.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { placesService } from './places.service.js';

export const placesRouter = Router();
placesRouter.get(
  '/search',
  authenticate,
  placeSearchLimiter,
  validateQuery(placeSearchQuerySchema),
  async (_req: Request, res: Response) => {
    const { q, limit, lat, lng } = res.locals.query;
    const near = lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
    const body: PlaceSearchResponse = {
      results: await placesService.search(q, limit, near),
      source: 'external_api',
    };
    res.json({ data: body });
  },
);

// D-031: offbeat spots near a place.
placesRouter.get(
  '/offbeat',
  authenticate,
  placeSearchLimiter,
  validateQuery(offbeatQuerySchema),
  async (_req: Request, res: Response) =>
    void res.json({ data: await insightsService.offbeat(res.locals.query) }),
);

// D-026: trip-timing insights for a place and date window (not trip-scoped: used before a place is suggested).
placesRouter.get(
  '/insights',
  authenticate,
  placeSearchLimiter,
  validateQuery(placeInsightsQuerySchema),
  async (_req: Request, res: Response) =>
    void res.json({ data: await insightsService.forPlace(res.locals.query) }),
);
