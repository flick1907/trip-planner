import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { db } from '../../lib/db.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeTrip, makeUser, type TestUser } from '../../test/factories.js';

const pin = { provider: 'manual', name: 'Our campsite', latitude: 46.6, longitude: 11.72 } as const;
const tiler = {
  provider: 'maptiler',
  providerPlaceId: 'poi.42',
  name: 'Seceda',
  address: 'Ortisei, Italy',
  latitude: 46.6008,
  longitude: 11.7225,
} as const;
const body = (place: object = pin, extra: object = {}) => ({
  place,
  title: 'Seceda ridge',
  category: 'sightseeing',
  ...extra,
});

describe.skipIf(!hasDb)('destinations (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const url = (p = '') => `/api/v1/trips/${g.tripId}/destinations${p}`;

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
  }, 60_000);
  beforeEach(async () => {
    g = await makeGroup(app, users);
  });

  it('manual pin is user_provided; provider place is external_api and deduplicated', async () => {
    const a = await request(app)
      .post(url())
      .set(users.member.auth)
      .send(body(pin, { estimatedCostMinor: 4500 }));
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({
      status: 'suggested',
      version: 1,
      estimatedCostMinor: 4500,
      currency: 'EUR',
      place: { provider: 'manual', source: 'user_provided', latitude: 46.6 },
    });
    const b1 = await request(app).post(url()).set(users.member.auth).send(body(tiler));
    const b2 = await request(app)
      .post(url())
      .set(users.admin.auth)
      .send(body(tiler, { title: 'Again' }));
    expect(b1.body.data.place.source).toBe('external_api');
    expect(b2.body.data.place.id).toBe(b1.body.data.place.id);
    expect(await db.place.count({ where: { providerPlaceId: 'poi.42' } })).toBe(1);
  });

  it('validates coordinates and provider refs', async () => {
    for (const place of [
      { ...pin, latitude: 91 },
      { ...pin, longitude: -181 },
      { ...tiler, providerPlaceId: undefined },
    ])
      expect((await request(app).post(url()).set(users.member.auth).send(body(place))).status).toBe(
        400,
      );
  });

  it('lists with filters and cursor pagination', async () => {
    for (const category of ['food', 'food', 'sightseeing'])
      await request(app).post(url()).set(users.member.auth).send(body(pin, { category }));
    const food = await request(app).get(url('?category=food')).set(users.member.auth);
    expect(food.body.data).toHaveLength(2);
    const p1 = await request(app).get(url('?limit=2')).set(users.member.auth);
    expect(p1.body.meta).toMatchObject({ hasMore: true, nextCursor: expect.any(String) });
    const p2 = await request(app)
      .get(url(`?limit=2&cursor=${p1.body.meta.nextCursor}`))
      .set(users.member.auth);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.meta.hasMore).toBe(false);
  });

  it('author edits own; others need admin; only admins confirm', async () => {
    const d = (await request(app).post(url()).set(users.member.auth).send(body())).body.data;
    const mine = await request(app)
      .patch(url(`/${d.id}`))
      .set(users.member.auth)
      .send({ version: 1, status: 'shortlisted' });
    expect(mine.status).toBe(200);
    const confirm = await request(app)
      .patch(url(`/${d.id}`))
      .set(users.member.auth)
      .send({ version: 2, status: 'confirmed' });
    expect(confirm.status).toBe(403);
    const byAdmin = await request(app)
      .patch(url(`/${d.id}`))
      .set(users.admin.auth)
      .send({ version: 2, status: 'confirmed' });
    expect(byAdmin.body.data).toMatchObject({
      status: 'confirmed',
      confirmedByMemberId: g.adminMemberId,
      version: 3,
    });

    const other = (await request(app).post(url()).set(users.admin.auth).send(body())).body.data;
    expect(
      (
        await request(app)
          .patch(url(`/${other.id}`))
          .set(users.member.auth)
          .send({ version: 1, title: 'x' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(url(`/${other.id}`))
          .set(users.member.auth)
      ).status,
    ).toBe(403);
  });

  it('stale version → VERSION_CONFLICT with the current record', async () => {
    const d = (await request(app).post(url()).set(users.member.auth).send(body())).body.data;
    const [r1, r2] = await Promise.all([
      request(app)
        .patch(url(`/${d.id}`))
        .set(users.member.auth)
        .send({ version: 1, title: 'A' }),
      request(app)
        .patch(url(`/${d.id}`))
        .set(users.owner.auth)
        .send({ version: 1, title: 'B' }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    const lost = r1.status === 409 ? r1 : r2;
    expect(lost.body.error.code).toBe('VERSION_CONFLICT');
    expect(lost.body.error.details.current.version).toBe(2);
  });

  it('soft delete hides it; history row stays', async () => {
    const d = (await request(app).post(url()).set(users.member.auth).send(body())).body.data;
    expect(
      (
        await request(app)
          .delete(url(`/${d.id}`))
          .set(users.member.auth)
      ).status,
    ).toBe(204);
    expect((await request(app).get(url()).set(users.member.auth)).body.data).toHaveLength(0);
    expect(
      (await db.destination.findUniqueOrThrow({ where: { id: d.id } })).deletedAt,
    ).not.toBeNull();
  });

  it('isolation: outsiders 404; cross-trip ids 404; alternatives must be in-trip', async () => {
    const d = (await request(app).post(url()).set(users.member.auth).send(body())).body.data;
    expect((await request(app).get(url()).set(users.outsider.auth)).status).toBe(404);
    const b = await makeTrip(app, users.outsider);
    const other = `/api/v1/trips/${b.tripId}/destinations`;
    expect(
      (
        await request(app)
          .patch(`${other}/${d.id}`)
          .set(users.outsider.auth)
          .send({ version: 1, title: 'x' })
      ).status,
    ).toBe(404);
    expect((await request(app).delete(`${other}/${d.id}`).set(users.outsider.auth)).status).toBe(
      404,
    );
    const alt = await request(app)
      .post(other)
      .set(users.outsider.auth)
      .send(body(pin, { alternativeToId: d.id }));
    expect(alt.status).toBe(400);
  });

  it('archived trip is read-only', async () => {
    await request(app).post(`/api/v1/trips/${g.tripId}/archive`).set(users.owner.auth);
    expect((await request(app).post(url()).set(users.owner.auth).send(body())).status).toBe(409);
  });
});

describe('place search', () => {
  const app = createApp();
  it('requires sign-in and validates the query', async () => {
    expect((await request(app).get('/api/v1/places/search?q=lisbon')).status).toBe(401);
  });
  it.skipIf(!hasDb)(
    'short query → 400; no provider key in tests → 503 PROVIDER_UNAVAILABLE',
    async () => {
      const u = await makeUser(app);
      expect((await request(app).get('/api/v1/places/search?q=ab').set(u.auth)).status).toBe(400);
      const r = await request(app).get('/api/v1/places/search?q=lisbon').set(u.auth);
      expect(r.status).toBe(503);
      expect(r.body.error.code).toBe('PROVIDER_UNAVAILABLE');
    },
  );
});
