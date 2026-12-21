import {
  createItineraryItemSchema,
  deleteItineraryItemQuerySchema,
  itineraryLegsQuerySchema,
  itineraryDateParamSchema,
  moveItineraryItemSchema,
  updateItineraryItemSchema,
} from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { uuidParam, validateBody } from '../../middleware/validate.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { AppError } from '../../lib/errors.js';
import { itineraryService as svc } from './itinerary.service.js';
import { legsService } from './legs.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. API_SPECIFICATION §Itinerary. */
export const itineraryRouter = Router({ mergeParams: true });
itineraryRouter.param('itemId', uuidParam);
itineraryRouter.param('date', (_req, _res, next, v) => {
  if (!itineraryDateParamSchema.safeParse(v).success)
    throw new AppError('VALIDATION_ERROR', 'Invalid date', [
      { path: 'date', message: 'Use YYYY-MM-DD' },
    ]);
  next();
});
const id = (req: Request) => String(req.params.itemId);

itineraryRouter.get(
  '/itinerary',
  async (req: Request, res: Response) => void res.json({ data: await svc.get(tripActor(req)) }),
);
itineraryRouter.get(
  '/itinerary/legs',
  validateQuery(itineraryLegsQuerySchema),
  async (req: Request, res: Response) =>
    void res.json({
      data: await legsService.get(tripActor(req), (res.locals.query as { date?: string }).date),
    }),
);
itineraryRouter.post(
  '/itinerary/days/:date/items',
  validateBody(createItineraryItemSchema),
  async (req: Request, res: Response) =>
    void res
      .status(201)
      .json({ data: await svc.create(tripActor(req), String(req.params.date), req.body) }),
);
itineraryRouter.patch(
  '/itinerary/items/:itemId',
  validateBody(updateItineraryItemSchema),
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.update(tripActor(req), id(req), req.body) }),
);
itineraryRouter.post(
  '/itinerary/items/:itemId/move',
  validateBody(moveItineraryItemSchema),
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.move(tripActor(req), id(req), req.body) }),
);
itineraryRouter.delete(
  '/itinerary/items/:itemId',
  validateQuery(deleteItineraryItemQuerySchema),
  async (req: Request, res: Response) => {
    await svc.remove(tripActor(req), id(req), res.locals.query.version);
    res.status(204).end();
  },
);
