import { createServer } from 'node:http';
import { createApp } from './app.js';
import { config } from './lib/config.js';
import { db } from './lib/db.js';
import { logger } from './lib/logger.js';
import { attachRealtime } from './modules/realtime/realtime.js';
import { recommendationsService } from './modules/recommendations/recommendations.service.js';

const server = createServer(createApp());
attachRealtime(server);
server.listen(config.PORT, () => {
  logger.info(`api listening on :${config.PORT}`);
  // Fill the external-data cache quietly so the first recommendations request is fast.
  void recommendationsService.warm().then(() => logger.info('recommendations cache warm'));
  // Gaps left by rate-limited sources fill in on later passes (cache hits are free).
  setInterval(() => void recommendationsService.warm(), 20 * 60_000).unref();
});

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => server.close(() => void db.$disconnect().then(() => process.exit(0))));
