import {
  createPollSchema,
  decisionSchema,
  listPollsQuerySchema,
  voteSchema,
} from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { uuidParam, validateBody } from '../../middleware/validate.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { pollsService as svc } from './polls.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. API_SPECIFICATION §Polls. */
export const pollsRouter = Router({ mergeParams: true });
pollsRouter.param('pollId', uuidParam);
const id = (req: Request) => String(req.params.pollId);
const send = (res: Response, data: unknown, status = 200) => void res.status(status).json({ data });

pollsRouter.post('/polls', validateBody(createPollSchema), async (req, res) =>
  send(res, await svc.create(tripActor(req), req.body), 201),
);
pollsRouter.get('/polls', validateQuery(listPollsQuerySchema), async (req, res) =>
  send(res, await svc.list(tripActor(req), res.locals.query.status)),
);
pollsRouter.get('/polls/:pollId', async (req, res) =>
  send(res, await svc.get(tripActor(req), id(req))),
);
pollsRouter.put('/polls/:pollId/vote', validateBody(voteSchema), async (req, res) =>
  send(res, await svc.vote(tripActor(req), id(req), req.body.optionId)),
);
pollsRouter.post('/polls/:pollId/close', async (req, res) =>
  send(res, await svc.close(tripActor(req), id(req))),
);
pollsRouter.post('/polls/:pollId/decision', validateBody(decisionSchema), async (req, res) =>
  send(res, await svc.decide(tripActor(req), id(req), req.body)),
);
pollsRouter.delete('/polls/:pollId', async (req, res) => {
  await svc.cancel(tripActor(req), id(req));
  res.status(204).end();
});
