import { myPlanSchema } from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { validateBody } from '../../middleware/validate.js';
import { planService as svc } from './plan.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. Each member sees only their own plan. */
export const planRouter = Router({ mergeParams: true });
planRouter.get(
  '/budget/estimates/me',
  async (req: Request, res: Response) => void res.json({ data: await svc.mine(tripActor(req)) }),
);
planRouter.put(
  '/budget/estimates/me',
  validateBody(myPlanSchema),
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.saveMine(tripActor(req), req.body) }),
);
planRouter.get(
  '/route-plan',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.routePlan(tripActor(req)) }),
);
