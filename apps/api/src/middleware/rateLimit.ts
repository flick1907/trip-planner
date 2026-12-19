import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { config } from '../lib/config.js';
import { AppError } from '../lib/errors.js';

// shortcut: in-memory store, fine for a single instance (SECURITY.md); use a Redis store when scaled.
const limiter = (
  windowMs: number,
  limit: number,
  key?: (ip: string, req: Request) => string,
  skipInTests = false,
) =>
  rateLimit({
    skip: () => skipInTests && config.NODE_ENV === 'test',
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) =>
      key ? key(ipKeyGenerator(req.ip ?? ''), req) : ipKeyGenerator(req.ip ?? ''),
    handler: (_req, _res, next) => next(new AppError('RATE_LIMITED', 'Too many requests')),
  });

// Skipped in tests: suites make hundreds of requests from one IP. authLimiter stays on (it has its own test).
export const globalLimiter = limiter(60_000, 300, undefined, true);

/** 10 / 15 min per IP+email (SECURITY.md). */
export const authLimiter = limiter(15 * 60_000, 10, (ip, req) => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return `${ip}|${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
});

/** Invitation preview/accept per IP (SECURITY.md) — slows token guessing. */
export const invitationLimiter = limiter(15 * 60_000, 30, undefined, true);

/** Place search per user — protects the provider quota (SECURITY.md). Use after authenticate. */
export const placeSearchLimiter = limiter(60_000, 60, (ip, req) => req.actor?.userId ?? ip, true);
