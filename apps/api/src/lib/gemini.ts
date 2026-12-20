import { config } from './config.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

// D-028: Gemini over REST (no SDK dependency). Server-only key; every call goes through the budget below.
type Part = { text: string };
export type GeminiTurn = { role: 'user' | 'model'; parts: Part[] };
type Schema = Record<string, unknown>;

/** Sliding-window budget shared by every Gemini caller (free tier protection). */
const calls: number[] = [];
function takeBudget(now = Date.now()) {
  while (calls.length && calls[0]! < now - 86_400_000) calls.shift();
  const lastMinute = calls.filter((t) => t > now - 60_000).length;
  if (lastMinute >= config.GEMINI_RPM || calls.length >= config.GEMINI_RPD)
    throw new AppError('RATE_LIMITED', 'The AI assistant is busy — try again in a minute');
  calls.push(now);
}
export const geminiBudget = { reset: () => void calls.splice(0) }; // tests

export const geminiAvailable = () => !!config.GEMINI_API_KEY;

/** A non-2xx answer from Gemini; `status` drives retry / fallback. */
export class GeminiHttpError extends Error {
  constructor(readonly status: number) {
    super(`gemini ${status}`);
  }
}

/** Swappable transport so tests never hit the network. */
export const geminiTransport = {
  async post(model: string, body: unknown): Promise<unknown> {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.GEMINI_API_KEY! },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25_000),
      },
    );
    if (!res.ok) throw new GeminiHttpError(res.status);
    return res.json();
  },
};

/** Backoff between retries of the same model (tests set it to 0). */
export const geminiRetry = { delayMs: 700 };
const MAX_ATTEMPTS = 4; // across all models: protects the free tier when Google is having a bad minute

const models = () =>
  [config.GEMINI_MODEL, ...config.GEMINI_FALLBACK_MODELS.split(',')]
    .map((m) => m.trim())
    .filter((m, i, a) => m && a.indexOf(m) === i);

function readJson(body: unknown): unknown {
  const parts =
    (body as { candidates?: { content?: { parts?: (Part & { thought?: boolean })[] } }[] })
      .candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought)
    .map((p) => p.text)
    .join('');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Structured JSON generation. Returns the parsed object (callers still validate it with Zod).
 * Overload (5xx), timeouts and garbled output retry once, then fall back to the next model; a 429 moves
 * straight to the next model (free-tier quotas are per model). A rejected key stops immediately.
 */
export async function generateJson(opts: {
  system: string;
  turns: GeminiTurn[];
  schema: Schema;
  maxOutputTokens?: number;
  temperature?: number;
}) {
  if (!geminiAvailable())
    throw new AppError('PROVIDER_UNAVAILABLE', 'The AI assistant is not configured');
  const request = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.turns,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: opts.schema,
      maxOutputTokens: opts.maxOutputTokens ?? 900,
      temperature: opts.temperature ?? 0.6,
    },
  };
  let attempts = 0;
  let rateLimited = false;
  outer: for (const model of models()) {
    for (let retry = 0; retry < 2 && attempts < MAX_ATTEMPTS; retry++) {
      takeBudget();
      attempts++;
      let body: unknown;
      try {
        body = await geminiTransport.post(model, request);
      } catch (err) {
        const status = err instanceof GeminiHttpError ? err.status : 0; // 0 = network / timeout
        logger.warn({ model, status, attempt: attempts }, 'gemini error');
        if (status === 401 || status === 403) break outer; // bad key: no model will work
        if (status === 429) {
          rateLimited = true;
          continue outer;
        }
        if (status === 400 || status === 404) continue outer; // model not available for this key
        if (retry === 0 && geminiRetry.delayMs)
          await new Promise((r) => setTimeout(r, geminiRetry.delayMs));
        continue;
      }
      const json = readJson(body);
      if (json !== undefined) return json;
      logger.warn({ model, attempt: attempts }, 'gemini unreadable answer');
    }
  }
  throw rateLimited
    ? new AppError('RATE_LIMITED', 'The AI quota is used up for now — try again later')
    : new AppError(
        'PROVIDER_UNAVAILABLE',
        'The AI assistant is busy right now — please try again in a moment',
      );
}
