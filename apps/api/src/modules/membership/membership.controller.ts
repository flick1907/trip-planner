import type { Request, Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { emitTripChange } from '../realtime/realtime.js';
import { membershipService as svc } from './membership.service.js';

const id = (req: Request, key: string) => String(req.params[key]);

export const membershipController = {
  list: async (req: Request, res: Response) =>
    void res.json({ data: await svc.list(tripActor(req)) }),
  changeRole: async (req: Request, res: Response) =>
    void res.json({
      data: {
        membership: await svc.changeRole(tripActor(req), id(req, 'memberId'), req.body.role),
      },
    }),
  remove: async (req: Request, res: Response) => {
    await svc.removeOrLeave(tripActor(req), id(req, 'memberId'));
    res.status(204).end();
  },
  transferOwnership: async (req: Request, res: Response) =>
    void res.json({ data: await svc.transferOwnership(tripActor(req), req.body.memberId) }),
  listInvitations: async (req: Request, res: Response) =>
    void res.json({ data: await svc.listInvitations(tripActor(req)) }),
  createInvitation: async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.createInvitation(tripActor(req), req.body) }),
  revokeInvitation: async (req: Request, res: Response) => {
    await svc.revokeInvitation(tripActor(req), id(req, 'id'));
    res.status(204).end();
  },
  preview: async (req: Request, res: Response) =>
    void res.json({ data: await svc.preview(id(req, 'token')) }),
  accept: async (req: Request, res: Response) => {
    const data = await svc.accept(req.actor!, id(req, 'token'));
    res.json({ data });
    emitTripChange(data.trip.id, 'members', data.membership.id); // after commit (D-035)
  },
};
