import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { config } from './lib/config.js';
import { db } from './lib/db.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { globalLimiter } from './middleware/rateLimit.js';
import { requestId } from './middleware/requestId.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { invitationsRouter } from './modules/membership/membership.routes.js';
import { insightsRouter } from './modules/insights/insights.routes.js';
import { recommendationsRouter } from './modules/recommendations/recommendations.routes.js';
import { placesRouter } from './modules/places/places.routes.js';
import { tripsRouter } from './modules/trips/trips.routes.js';
import { usersRouter } from './modules/users/users.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => (req as express.Request).id }));
  app.use(helmet({ referrerPolicy: { policy: 'strict-origin-when-cross-origin' } }));
  app.use(cors({ origin: config.CORS_ORIGINS, credentials: true }));

  app.get('/healthz', (_req, res) => void res.json({ data: { ok: true } }));
  app.get('/readyz', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ data: { ok: true } });
  });

  app.use(globalLimiter);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const v1 = express.Router();
  v1.use('/auth', authRouter);
  v1.use('/trips', tripsRouter);
  v1.use('/invitations', invitationsRouter);
  v1.use('/places', placesRouter);
  v1.use('/insights', insightsRouter);
  v1.use('/recommendations', recommendationsRouter);
  v1.use(usersRouter);
  app.use('/api/v1', v1);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
