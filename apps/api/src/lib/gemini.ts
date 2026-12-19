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
    if (res.status === 429)
      throw new AppError('RATE_LIMITED', 'The AI quota is used up for now — try again later');
    if (!res.ok) {
      logger.warn({ status: res.status }, 'gemini error');
      throw new AppError('PROVIDER_UNAVAILABLE', 'The AI assistant is unavailable right now');
    }
    return res.json();
  },
};

/** Structured JSON generation. Returns the parsed object (callers still validate it with Zod). */
export async function generateJson(opts: {
  system: string;
  turns: GeminiTurn[];
  schema: Schema;
  maxOutputTokens?: number;
  temperature?: number;
}) {
  if (!geminiAvailable())
    throw new AppError('PROVIDER_UNAVAILABLE', 'The AI assistant is not configured');
  takeBudget();
  let body: unknown;
  try {
    body = await geminiTransport.post(config.GEMINI_MODEL, {
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: opts.turns,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: opts.schema,
        maxOutputTokens: opts.maxOutputTokens ?? 900,
        temperature: opts.temperature ?? 0.6,
      },
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('PROVIDER_UNAVAILABLE', 'The AI assistant is unavailable right now');
  }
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
    throw new AppError('PROVIDER_UNAVAILABLE', 'The AI assistant returned an unreadable answer');
  }
}
