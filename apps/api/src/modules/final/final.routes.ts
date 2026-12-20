import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { finalService } from './final.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. API_SPECIFICATION §Final itinerary. */
export const finalRouter = Router({ mergeParams: true });
finalRouter.get(
  '/final-itinerary',
  async (req: Request, res: Response) =>
    void res.json({ data: await finalService.get(tripActor(req)) }),
);
