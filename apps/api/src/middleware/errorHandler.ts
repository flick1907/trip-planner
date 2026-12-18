import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ErrorEnvelope } from '@rendezvous/shared';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

function toAppError(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  const code = (err as { code?: unknown })?.code;
  if (code === 'P2002') return new AppError('CONFLICT', 'Already exists');
  if (code === 'P2025') return new AppError('NOT_FOUND', 'Not found');
  // body-parser: malformed JSON / too large
  const type = (err as { type?: unknown })?.type;
  if (type === 'entity.parse.failed') return new AppError('VALIDATION_ERROR', 'Malformed JSON');
  if (type === 'entity.too.large') return new AppError('VALIDATION_ERROR', 'Body too large');
  return null;
}

export const notFound: RequestHandler = () => {
  throw new AppError('NOT_FOUND', 'Not found');
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appErr = toAppError(err);
  if (!appErr) logger.error({ err, requestId: req.id }, 'unhandled error');
  const body: ErrorEnvelope = {
    error: {
      code: appErr?.code ?? 'INTERNAL',
      message: appErr?.message ?? 'Something went wrong',
      ...(appErr?.details ? { details: appErr.details } : {}),
      requestId: req.id,
    },
  };
  res.status(appErr?.status ?? 500).json(body);
};
