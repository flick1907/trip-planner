import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { db } from '../../lib/db.js';
import { hasDb, resetDb } from '../../test/db.js';

const XHR = { 'X-Requested-With': 'fetch' };
let n = 0;
const newUser = () => ({
  email: `user${++n}-${Date.now()}@example.test`,
  password: 'a-long-test-passphrase',
  displayName: 'Test User',
});
const cookieOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('rv_refresh='))!;
const tokenOf = (cookie: string) => cookie.split(';')[0]!;

describe.skipIf(!hasDb)('auth (Postgres)', () => {
  const app = createApp();
  beforeEach(resetDb);

  it('register → me, stores argon2id hash, sets hardened cookie', async () => {
    const u = newUser();
    const reg = await request(app).post('/api/v1/auth/register').send(u);
    expect(reg.status).toBe(201);
    expect(reg.body.data.user).toMatchObject({ email: u.email, displayName: 'Test User' });
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    const cookie = cookieOf(reg);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);

    const row = await db.user.findFirstOrThrow({ where: { email: u.email } });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);

    const me = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`);
    expect(me.body.data.user.id).toBe(row.id);
  });

  it('duplicate email (case-insensitive) → 409', async () => {
    const u = newUser();
    await request(app).post('/api/v1/auth/register').send(u);
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...u, email: u.email.toUpperCase() });
    expect(res.status).toBe(409);
  });

  it('rejects common password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...newUser(), password: 'password123' });
    expect(res.status).toBe(400);
  });

  it('login: wrong password and unknown email give identical errors', async () => {
    const u = newUser();
    await request(app).post('/api/v1/auth/register').send(u);
    const a = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'wrong-pass-123' });
    const b = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.test', password: 'wrong-pass-123' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password });
    expect(ok.status).toBe(200);
  });

  it('refresh rotates; reusing the old token revokes the family', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(newUser());
    const t1 = tokenOf(cookieOf(reg));

    const r1 = await request(app).post('/api/v1/auth/refresh').set(XHR).set('Cookie', t1);
    expect(r1.status).toBe(200);
    expect(r1.body.data.accessToken).toBeTruthy();
    const t2 = tokenOf(cookieOf(r1));
    expect(t2).not.toBe(t1);

    const reuse = await request(app).post('/api/v1/auth/refresh').set(XHR).set('Cookie', t1);
    expect(reuse.status).toBe(401);
    // t2 was in the same family → now revoked too
    const after = await request(app).post('/api/v1/auth/refresh').set(XHR).set('Cookie', t2);
    expect(after.status).toBe(401);
  });

  it('concurrent refresh with the same token: at most one succeeds', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(newUser());
    const t1 = tokenOf(cookieOf(reg));
    const results = await Promise.all(
      [1, 2, 3].map(() => request(app).post('/api/v1/auth/refresh').set(XHR).set('Cookie', t1)),
    );
    expect(results.filter((r) => r.status === 200).length).toBeLessThanOrEqual(1);
  });

  it('logout revokes the session', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(newUser());
    const t1 = tokenOf(cookieOf(reg));
    const out = await request(app).post('/api/v1/auth/logout').set(XHR).set('Cookie', t1);
    expect(out.status).toBe(204);
    const r = await request(app).post('/api/v1/auth/refresh').set(XHR).set('Cookie', t1);
    expect(r.status).toBe(401);
  });

  it('PATCH /me and POST /me/password', async () => {
    const u = newUser();
    const reg = await request(app).post('/api/v1/auth/register').send(u);
    const auth = { Authorization: `Bearer ${reg.body.data.accessToken}` };
    const p = await request(app).patch('/api/v1/me').set(auth).send({ displayName: 'Renamed' });
    expect(p.body.data.user.displayName).toBe('Renamed');
    const bad = await request(app)
      .post('/api/v1/me/password')
      .set(auth)
      .send({ currentPassword: 'nope', newPassword: 'another-long-pass' });
    expect(bad.status).toBe(400);
    const ok = await request(app)
      .post('/api/v1/me/password')
      .set(auth)
      .send({ currentPassword: u.password, newPassword: 'another-long-pass' });
    expect(ok.status).toBe(204);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: 'another-long-pass' });
    expect(login.status).toBe(200);
  });

  it('auth endpoints are rate limited per IP+email', async () => {
    const body = { email: 'limit@example.test', password: 'whatever-123' };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++)
      statuses.push((await request(app).post('/api/v1/auth/login').send(body)).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
