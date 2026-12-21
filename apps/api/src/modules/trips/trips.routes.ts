import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { broadcastWrites } from '../../middleware/broadcastWrites.js';
import { tripContext } from '../../middleware/tripContext.js';
import { validateBody } from '../../middleware/validate.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { destinationsRouter } from '../destinations/destinations.routes.js';
import { itineraryRouter } from '../itinerary/itinerary.routes.js';
import { pollsRouter } from '../polls/polls.routes.js';
import { assistantRouter } from '../assistant/assistant.routes.js';
import { planRouter } from '../plan/plan.routes.js';
import { expensesRouter } from '../expenses/expenses.routes.js';
import { finalRouter } from '../final/final.routes.js';
import { tripMembershipRouter } from '../membership/membership.routes.js';
import { tripsController as c } from './trips.controller.js';
import { createTripSchema, listTripsQuerySchema, updateTripSchema } from './trips.schemas.js';

export const tripsRouter = Router();
tripsRouter.use(authenticate);
tripsRouter.post('/', validateBody(createTripSchema), c.create);
tripsRouter.get('/', validateQuery(listTripsQuerySchema), c.list);

// Everything under /:tripId requires an active membership (404 otherwise).
const trip = Router({ mergeParams: true });
trip.use(tripContext, broadcastWrites);
trip.get('/', c.get);
trip.patch('/', validateBody(updateTripSchema), c.update);
trip.post('/archive', c.archive);
trip.use(tripMembershipRouter);
trip.use(destinationsRouter);
trip.use(itineraryRouter);
trip.use(pollsRouter);
trip.use(assistantRouter);
trip.use(planRouter);
trip.use(expensesRouter);
trip.use(finalRouter);
tripsRouter.use('/:tripId', trip);
