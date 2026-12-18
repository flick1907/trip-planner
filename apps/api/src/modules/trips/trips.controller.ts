import type { Request, Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { tripsService as svc } from './trips.service.js';

export const tripsController = {
  create: async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.create(req.actor!, req.body) }),
  list: async (req: Request, res: Response) =>
    void res.json({ data: await svc.list(req.actor!, res.locals.query.status) }),
  get: async (req: Request, res: Response) =>
    void res.json({ data: await svc.get(tripActor(req)) }),
  update: async (req: Request, res: Response) =>
    void res.json({ data: await svc.update(tripActor(req), req.body) }),
  archive: async (req: Request, res: Response) =>
    void res.json({ data: await svc.archive(tripActor(req)) }),
};
