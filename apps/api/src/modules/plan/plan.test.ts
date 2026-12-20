import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { config } from '../../lib/config.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('my budget, origin and route plan (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const url = (p: string) => `/api/v1/trips/${g.tripId}${p}`;

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
    // Routing offline in tests → straight-line fallback (never a network call).
    Object.assign(config, { OSRM_URL: 'http://127.0.0.1:9' });
  }, 60_000);
  beforeEach(async () => {
    g = await makeGroup(app, users);
  });

  it('each member keeps a private budget + origin; outsiders are refused', async () => {
    const put = await request(app)
      .put(url('/budget/estimates/me'))
      .set(users.member.auth)
      .send({
        maxTotalMinor: 4_000_000,
        origin: { name: 'Mumbai', latitude: 19.076, longitude: 72.8777 },
      });
    expect(put.status).toBe(200);
    expect(put.body.data).toMatchObject({ maxTotalMinor: 4_000_000, origin: { name: 'Mumbai' } });

    expect(
      (await request(app).get(url('/budget/estimates/me')).set(users.owner.auth)).body.data,
    ).toBeNull();
    expect(
      (await request(app).get(url('/budget/estimates/me')).set(users.member.auth)).body.data
        .maxTotalMinor,
    ).toBe(4_000_000);
    expect(
      (await request(app).get(url('/budget/estimates/me')).set(users.outsider.auth)).status,
    ).toBe(404);

    // Omitting origin keeps it; null clears it.
    await request(app)
      .put(url('/budget/estimates/me'))
      .set(users.member.auth)
      .send({ maxTotalMinor: 100 });
    let me = (await request(app).get(url('/budget/estimates/me')).set(users.member.auth)).body.data;
    expect(me.origin?.name).toBe('Mumbai');
    await request(app)
      .put(url('/budget/estimates/me'))
      .set(users.member.auth)
      .send({ maxTotalMinor: 100, origin: null });
    me = (await request(app).get(url('/budget/estimates/me')).set(users.member.auth)).body.data;
    expect(me.origin).toBeNull();

    const bad = await request(app)
      .put(url('/budget/estimates/me'))
      .set(users.member.auth)
      .send({ maxTotalMinor: 1.5 });
    expect(bad.status).toBe(400);
  });

  it('route plan: suggests a shorter order and keeps home legs out of the pace', async () => {
    const add = (title: string, latitude: number, longitude: number) =>
      request(app)
        .post(url('/destinations'))
        .set(users.member.auth)
        .send({
          place: { provider: 'manual', name: title, latitude, longitude },
          title,
          category: 'sightseeing',
        });
    await add('Kasol', 32.01, 77.315);
    await add('Shimla', 31.1048, 77.1734);
    await add('Manali', 32.2432, 77.1892);
    await request(app)
      .put(url('/budget/estimates/me'))
      .set(users.member.auth)
      .send({
        maxTotalMinor: 4_000_000,
        origin: { name: 'Delhi', latitude: 28.61, longitude: 77.21 },
      });

    const r = await request(app).get(url('/route-plan')).set(users.member.auth);
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(d.source).toBe('straight_line');
    expect(d.asAdded.stops.map((s: { name: string }) => s.name)).toEqual([
      'Delhi',
      'Kasol',
      'Shimla',
      'Manali',
    ]);
    expect(d.optimized.savesHours).toBeGreaterThan(0);
    expect(d.getThere.legs).toHaveLength(2);
    expect(d.pace.longLegs).toHaveLength(0);
    expect(d.budget).toMatchObject({
      totalMinor: 4_000_000,
      transport: null,
      faresConnected: false,
    });

    // Another member without an origin gets an open route and no budget.
    const o = (await request(app).get(url('/route-plan')).set(users.owner.auth)).body.data;
    expect(o.getThere).toBeNull();
    expect(o.budget).toBeNull();
  });
});
