import type { Request, Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { destinationsService as svc } from './destinations.service.js';

export const destinationsController = {
  create: async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.create(tripActor(req), req.body) }),
  list: async (req: Request, res: Response) =>
    void res.json(await svc.list(tripActor(req), res.locals.query)),
  update: async (req: Request, res: Response) =>
    void res.json({ data: await svc.update(tripActor(req), String(req.params.id), req.body) }),
  remove: async (req: Request, res: Response) => {
    await svc.remove(tripActor(req), String(req.params.id));
    res.status(204).end();
  },
};
