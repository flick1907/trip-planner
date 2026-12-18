import { placeSearchQuerySchema, type PlaceSearchResponse } from '@rendezvous/shared';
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
    const body: PlaceSearchResponse = { results: await placesService.search(q, limit, near), source: 'external_api' };
    res.json({ data: body });
  },
);
