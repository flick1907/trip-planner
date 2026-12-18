import type { RequestHandler } from 'express';
import { AppError, unauthenticated } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/tokens.js';

export const authenticate: RequestHandler = async (req, _res, next) => {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  const userId = scheme === 'Bearer' && token ? await verifyAccessToken(token) : null;
  if (!userId) throw unauthenticated();
  req.actor = { userId, requestId: req.id };
  next();
};

/** CSRF guard for cookie-authenticated endpoints (AUTH_AND_PERMISSIONS.md §CSRF). */
export const requireXhrHeader: RequestHandler = (req, _res, next) => {
  if (!req.get('x-requested-with')) throw new AppError('FORBIDDEN', 'Missing X-Requested-With');
  next();
};
