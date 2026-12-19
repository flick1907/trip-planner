import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { db } from '../../lib/db.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, tripBody, type TestUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('itinerary (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const base = () => `/api/v1/trips/${g.tripId}/itinerary`;
  const d1 = tripBody.startDate;
  const d2 = new Date(Date.parse(d1) + 86_400_000).toISOString().slice(0, 10);
  const add = (u: TestUser, date: string, body: object) =>
    request(app).post(`${base()}/days/${date}/items`).set(u.auth).send(body);
  const titles = async (u: TestUser) =>
    (await request(app).get(base()).set(u.auth)).body.data.days.map(
      (d: { items: { title: string }[] }) => d.items.map((i) => i.title),
    );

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

  it('lists every trip day, appends and inserts in order', async () => {
    const a = await add(users.member, d1, {
      title: 'A',
      startTime: '09:00',
      endTime: '10:00',
      estimatedCostMinor: 1200,
    });
    expect(a.status).toBe(201);
    expect(a.body.data).toMatchObject({ status: 'planned', version: 1, date: d1, currency: 'EUR' });
    const c = await add(users.member, d1, { title: 'C' });
    await add(users.member, d1, { title: 'B', afterItemId: a.body.data.id });
    const t = await titles(users.member);
    expect(t[0]).toEqual(['A', 'B', 'C']);
    expect(t.length).toBeGreaterThan(1); // all days present, even empty
    expect(c.status).toBe(201);
  });

  it('moves across days with neighbours and detects stale versions', async () => {
    const a = (await add(users.member, d1, { title: 'A' })).body.data;
    const x = (await add(users.member, d2, { title: 'X' })).body.data;
    const moved = await request(app)
      .post(`${base()}/items/${a.id}/move`)
      .set(users.member.auth)
      .send({ toDate: d2, beforeItemId: x.id, version: 1 });
    expect(moved.status).toBe(200);
    expect((await titles(users.member)).slice(0, 2)).toEqual([[], ['A', 'X']]);
    const stale = await request(app)
      .patch(`${base()}/items/${a.id}`)
      .set(users.member.auth)
      .send({ version: 1, title: 'old' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
    expect(stale.body.error.details.current.version).toBe(2);
  });

  it('rejects dates outside the trip, bad times and foreign anchors', async () => {
    expect((await add(users.member, '1999-01-01', { title: 'x' })).status).toBe(400);
    expect(
      (await add(users.member, d1, { title: 'x', startTime: '10:00', endTime: '09:00' })).status,
    ).toBe(400);
    expect((await add(users.member, d1, { title: 'x', startTime: '25:00' })).status).toBe(400);
    const other = (await add(users.member, d2, { title: 'other' })).body.data;
    expect((await add(users.member, d1, { title: 'x', afterItemId: other.id })).status).toBe(400);
  });

  it("admins policy: members propose, can't edit others; organisers can", async () => {
    await db.trip.update({ where: { id: g.tripId }, data: { itineraryEditPolicy: 'admins' } });
    const own = (await add(users.member, d1, { title: 'mine' })).body.data;
    expect(own.status).toBe('proposed');
    const org = (await add(users.admin, d1, { title: 'plan' })).body.data;
    expect(org.status).toBe('planned');
    expect(
      (
        await request(app)
          .patch(`${base()}/items/${org.id}`)
          .set(users.member.auth)
          .send({ version: 1, title: 'x' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`${base()}/items/${own.id}`)
          .set(users.member.auth)
          .send({ version: 1, status: 'planned' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`${base()}/items/${own.id}`)
          .set(users.owner.auth)
          .send({ version: 1, status: 'planned' })
      ).status,
    ).toBe(200);
  });

  it('soft-deletes with version and hides from outsiders', async () => {
    const a = (await add(users.member, d1, { title: 'A' })).body.data;
    expect(
      (await request(app).delete(`${base()}/items/${a.id}?version=9`).set(users.member.auth))
        .status,
    ).toBe(409);
    expect(
      (await request(app).delete(`${base()}/items/${a.id}?version=1`).set(users.member.auth))
        .status,
    ).toBe(204);
    expect((await titles(users.member))[0]).toEqual([]);
    expect((await request(app).get(base()).set(users.outsider.auth)).status).toBe(404);
    // Re-adding reuses a freed position slot without hitting the unique index.
    expect((await add(users.member, d1, { title: 'again' })).status).toBe(201);
  });
});
