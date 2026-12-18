import type { RequestHandler, RequestParamHandler } from 'express';
import { z, type ZodType } from 'zod';
import { AppError } from '../lib/errors.js';

/** Replaces req.body with the parsed (normalised, strict) value. */
export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    const r = schema.safeParse(req.body ?? {});
    if (!r.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Invalid request',
        r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }
    req.body = r.data;
    next();
  };

const uuid = z.uuid();
/** router.param handler: non-UUID ids are simply "not found" (avoids DB cast errors). */
export const uuidParam: RequestParamHandler = (_req, _res, next, value) => {
  if (!uuid.safeParse(value).success) throw new AppError('NOT_FOUND', 'Not found');
  next();
};
