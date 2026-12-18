import { createApp } from './app.js';
import { config } from './lib/config.js';
import { db } from './lib/db.js';
import { logger } from './lib/logger.js';

const server = createApp().listen(config.PORT, () =>
  logger.info(`api listening on :${config.PORT}`),
);

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => server.close(() => void db.$disconnect().then(() => process.exit(0))));
