import type { Request, Response } from 'express';
import { usersService } from './users.service.js';

export const usersController = {
  getMe: async (req: Request, res: Response) => {
    res.json({ data: { user: await usersService.getMe(req.actor!) } });
  },
  updateMe: async (req: Request, res: Response) => {
    res.json({ data: { user: await usersService.updateMe(req.actor!, req.body) } });
  },
  changePassword: async (req: Request, res: Response) => {
    await usersService.changePassword(req.actor!, req.body);
    res.status(204).end();
  },
};
