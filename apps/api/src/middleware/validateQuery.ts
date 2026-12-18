import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../lib/errors.js';

/** Parsed query is stored on res.locals.query (req.query is read-only in Express 5). */
export const validateQuery =
  (schema: ZodType): RequestHandler =>
  (req, res, next) => {
    const r = schema.safeParse(req.query);
    if (!r.success)
      throw new AppError(
        'VALIDATION_ERROR',
        'Invalid query',
        r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    res.locals.query = r.data;
    next();
  };
