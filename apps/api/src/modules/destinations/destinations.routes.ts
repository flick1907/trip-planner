import { Router } from 'express';
import { uuidParam, validateBody } from '../../middleware/validate.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { destinationsController as c } from './destinations.controller.js';
import {
  createDestinationSchema,
  listDestinationsQuerySchema,
  updateDestinationSchema,
} from './destinations.schemas.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. */
export const destinationsRouter = Router({ mergeParams: true });
destinationsRouter.param('id', uuidParam);
destinationsRouter.post('/destinations', validateBody(createDestinationSchema), c.create);
destinationsRouter.get('/destinations', validateQuery(listDestinationsQuerySchema), c.list);
destinationsRouter.patch('/destinations/:id', validateBody(updateDestinationSchema), c.update);
destinationsRouter.delete('/destinations/:id', c.remove);
