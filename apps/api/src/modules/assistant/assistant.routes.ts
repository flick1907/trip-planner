import { sendAssistantMessageSchema } from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { validateBody } from '../../middleware/validate.js';
import { assistantService as svc } from './assistant.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. */
export const assistantRouter = Router({ mergeParams: true });
assistantRouter.get(
  '/assistant',
  async (req: Request, res: Response) => void res.json({ data: await svc.thread(tripActor(req)) }),
);
assistantRouter.post(
  '/assistant/messages',
  validateBody(sendAssistantMessageSchema),
  async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.send(tripActor(req), req.body.message) }),
);
