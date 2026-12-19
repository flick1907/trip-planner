import { recommendationsQuerySchema } from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { placeSearchLimiter } from '../../middleware/rateLimit.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { recommendationsService as svc } from './recommendations.service.js';

export const recommendationsRouter = Router();
recommendationsRouter.use(authenticate, placeSearchLimiter);
recommendationsRouter.get(
  '/',
  validateQuery(recommendationsQuerySchema),
  async (_req: Request, res: Response) =>
    void res.json({ data: await svc.forDates(res.locals.query) }),
);
recommendationsRouter.get(
  '/brief',
  validateQuery(recommendationsQuerySchema),
  async (_req: Request, res: Response) =>
    void res.json({ data: await svc.brief(res.locals.query) }),
);
