import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  CORS_ORIGINS: z
    .string()
    .min(1)
    .transform((s) => s.split(',').map((o) => o.trim())),
  /** Optional: without it, place search answers 503 and the UI falls back to manual pins. */
  MAPTILER_API_KEY: z.string().min(1).optional(),
  /** Optional: without it, insights omit holidays (D-026). */
  CALENDARIFIC_API_KEY: z.string().min(1).optional(),
  /** Optional (D-028): without it, AI chat/summaries answer 503 and everything else still works. */
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  /** Tried in order when the main model is overloaded, rate-limited or unavailable (comma-separated). */
  GEMINI_FALLBACK_MODELS: z.string().default('gemini-flash-lite-latest,gemini-2.5-flash-lite'),
  /** Server-wide budget protecting the free tier: requests per minute / per day. */
  GEMINI_RPM: z.coerce.number().int().positive().default(8),
  GEMINI_RPD: z.coerce.number().int().positive().default(400),
  /** D-031 road distances. Default is the public OSRM demo (dev only, fair use); set your own/ORS in production. */
  OSRM_URL: z.string().url().default('https://router.project-osrm.org'),
  /** Chat messages per user per rolling window (credits; paid plans later). */
  AI_CHAT_CREDITS: z.coerce.number().int().positive().default(5),
  AI_CREDIT_WINDOW_HOURS: z.coerce.number().int().positive().default(24),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Names only — never print values (SECURITY.md §Secrets).
  const names = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Invalid environment: ${names}`);
}

export const config = parsed.data;
export const isProd = config.NODE_ENV === 'production';
