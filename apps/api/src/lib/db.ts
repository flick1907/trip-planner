import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { config } from './config.js';
import { AppError } from './errors.js';

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
});
export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** SERIALIZABLE transaction with retry on serialization failure (SYSTEM_ARCHITECTURE: max 3). */
export async function serializable<T>(fn: (tx: Tx) => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await db.$transaction(fn, { isolationLevel: 'Serializable' });
    } catch (err) {
      const code = (err as { code?: string }).code;
      const retryable = code === 'P2034' || /40001|could not serialize/.test(String(err));
      if (!retryable || i >= attempts)
        throw retryable ? new AppError('CONFLICT', 'Please retry') : err;
    }
  }
}
