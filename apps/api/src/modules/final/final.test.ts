import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, tripBody, type TestUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('final itinerary (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
  }, 60_000);

  it('composes planned data for members only', async () => {
    const g = await makeGroup(app, users);
    const url = `/api/v1/trips/${g.tripId}/final-itinerary`;
    expect((await request(app).get(url).set(users.outsider.auth)).status).toBe(404);

    const empty = (await request(app).get(url).set(users.member.auth)).body.data;
    expect(empty.days[0]).toMatchObject({
      date: tripBody.startDate,
      dayNumber: 1,
      items: [],
      legs: [],
    });
    expect(empty.totals).toMatchObject({ estimatedMinor: 0, provenance: 'calculated' });
    expect(empty.warnings.every((w: { kind: string }) => w.kind === 'no_stay')).toBe(true);

    await request(app)
      .post(`/api/v1/trips/${g.tripId}/itinerary/days/${tripBody.startDate}/items`)
      .set(users.owner.auth)
      .send({ title: 'Sunset walk', estimatedCostMinor: 1200 })
      .expect(201);
    const f = (await request(app).get(url).set(users.member.auth)).body.data;
    expect(f.days[0].items.map((i: { title: string }) => i.title)).toEqual(['Sunset walk']);
    expect(f.totals.estimatedMinor).toBe(1200);
    expect(f.warnings).toContainEqual(
      expect.objectContaining({ kind: 'no_time', title: 'Sunset walk' }),
    );
  });
});
