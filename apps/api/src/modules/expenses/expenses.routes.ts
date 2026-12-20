import {
  createExpenseSchema,
  createSettlementSchema,
  listExpensesQuerySchema,
} from '@rendezvous/shared';
import { Router, type Request, type Response } from 'express';
import { tripActor } from '../../middleware/tripContext.js';
import { uuidParam, validateBody } from '../../middleware/validate.js';
import { validateQuery } from '../../middleware/validateQuery.js';
import { expensesService as svc } from './expenses.service.js';

/** Mounted under /trips/:tripId after authenticate + tripContext (API_SPECIFICATION §Expenses & settlements). */
export const expensesRouter = Router({ mergeParams: true });
expensesRouter.param('id', uuidParam);
const id = (req: Request) => String(req.params.id);

expensesRouter.post(
  '/expenses',
  validateBody(createExpenseSchema),
  async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.create(tripActor(req), req.body) }),
);
expensesRouter.get(
  '/expenses',
  validateQuery(listExpensesQuerySchema),
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.list(tripActor(req), res.locals.query.status) }),
);
expensesRouter.post(
  '/expenses/:id/void',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.void(tripActor(req), id(req)) }),
);
expensesRouter.get(
  '/balances',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.balances(tripActor(req)) }),
);
expensesRouter.post(
  '/settlements',
  validateBody(createSettlementSchema),
  async (req: Request, res: Response) =>
    void res.status(201).json({ data: await svc.settle(tripActor(req), req.body) }),
);
expensesRouter.get(
  '/settlements',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.settlements(tripActor(req)) }),
);
expensesRouter.post(
  '/settlements/:id/confirm',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.decide(tripActor(req), id(req), 'confirmed') }),
);
expensesRouter.post(
  '/settlements/:id/reject',
  async (req: Request, res: Response) =>
    void res.json({ data: await svc.decide(tripActor(req), id(req), 'rejected') }),
);
