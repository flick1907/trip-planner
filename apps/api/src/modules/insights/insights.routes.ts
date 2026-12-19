import { dateInsightsQuerySchema } from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { placeSearchLimiter } from '../../middleware/rateLimit.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { insightsService } from './insights.service.js';

export const insightsRouter = Router();
insightsRouter.get(
  '/dates',
  authenticate,
  placeSearchLimiter,
  validateQuery(dateInsightsQuerySchema),
  async (_req: Request, res: Response) =>
    void res.json({ data: await insightsService.forDates(res.locals.query) }),
);
