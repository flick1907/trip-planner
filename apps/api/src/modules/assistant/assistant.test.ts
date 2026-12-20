import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { config } from '../../lib/config.js';
import { GeminiHttpError, geminiBudget, geminiRetry, geminiTransport } from '../../lib/gemini.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';

const reply = (obj: unknown) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }],
});

describe.skipIf(!hasDb)('AI assistant (Postgres, Gemini stubbed)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const url = () => `/api/v1/trips/${g.tripId}/assistant`;
  const send = (u: TestUser, message = 'Plan day 1') =>
    request(app).post(`${url()}/messages`).set(u.auth).send({ message });

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
  }, 60_000);
  beforeEach(async () => {
    g = await makeGroup(app, users);
    geminiBudget.reset();
    geminiRetry.delayMs = 0;
    Object.assign(config, { GEMINI_API_KEY: 'test-key' });
  });
  const saved = { key: config.GEMINI_API_KEY, rpm: config.GEMINI_RPM };
  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(config, { GEMINI_API_KEY: saved.key, GEMINI_RPM: saved.rpm });
  });

  it('answers with validated, normalised suggestions', async () => {
    const post = vi.spyOn(geminiTransport, 'post').mockResolvedValue(
      reply({
        reply: 'Try these.',
        suggestions: [
          { title: 'Fontainhas walk', dayNumber: 1, startTime: '9:30 AM', endTime: '11:00' },
          { title: 'Bad day', dayNumber: 99, startTime: 'noon' },
          { title: '  ' },
        ],
      }),
    );
    const r = await send(users.member);
    expect(r.status).toBe(201);
    expect(r.body.data.messages[1].suggestions).toEqual([
      { title: 'Fontainhas walk', dayNumber: 1, startTime: '09:30', endTime: '11:00', notes: null },
      { title: 'Bad day', dayNumber: null, startTime: null, endTime: null, notes: null },
    ]);
    expect(r.body.data.credits).toMatchObject({ used: 1, remaining: config.AI_CHAT_CREDITS - 1 });
    const sys = JSON.stringify(post.mock.calls[0]![1]);
    expect(sys).toContain('Test trip'); // grounded in the trip
  });

  it('enforces credits atomically, even for parallel sends', async () => {
    vi.spyOn(geminiTransport, 'post').mockResolvedValue(reply({ reply: 'ok', suggestions: [] }));
    const n = config.AI_CHAT_CREDITS + 3;
    const rs = await Promise.all(Array.from({ length: n }, () => send(users.admin)));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(config.AI_CHAT_CREDITS);
    const limited = rs.find((r) => r.status === 429)!;
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    const t = await request(app).get(url()).set(users.admin.auth);
    expect(t.body.data.credits.remaining).toBe(0);
    expect(t.body.data.credits.resetsAt).toBeTruthy();
  });

  it('refunds the credit when Gemini fails, and is private per user', async () => {
    vi.spyOn(geminiTransport, 'post').mockRejectedValue(new GeminiHttpError(503));
    expect((await send(users.owner)).status).toBe(503);
    const t = await request(app).get(url()).set(users.owner.auth);
    expect(t.body.data).toMatchObject({ messages: [], credits: { used: 0 } });
    expect((await request(app).get(url()).set(users.outsider.auth)).status).toBe(404);
  });

  it('server-wide budget stops bursts before they reach Gemini', async () => {
    const post = vi
      .spyOn(geminiTransport, 'post')
      .mockResolvedValue(reply({ reply: 'ok', suggestions: [] }));
    Object.assign(config, { GEMINI_RPM: 1 });
    expect((await send(users.member)).status).toBe(201);
    expect((await send(users.member)).status).toBe(429);
    expect(post).toHaveBeenCalledTimes(1);
  });
  it('rides out a Google overload: retries, then falls back to the next model', async () => {
    const post = vi
      .spyOn(geminiTransport, 'post')
      .mockRejectedValueOnce(new GeminiHttpError(503))
      .mockResolvedValueOnce(reply({ reply: 'ok after retry', suggestions: [] }));
    expect((await send(users.member)).status).toBe(201);
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]![0]).toBe(config.GEMINI_MODEL);

    post.mockReset();
    post
      .mockRejectedValueOnce(new GeminiHttpError(429)) // main model's free quota used up
      .mockResolvedValueOnce(reply({ reply: 'ok from fallback', suggestions: [] }));
    const r = await send(users.member);
    expect(r.status).toBe(201);
    expect(post.mock.calls[1]![0]).not.toBe(config.GEMINI_MODEL);
  });
});
