import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { clock } from '../../lib/clock.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';

// D-027 strict planning rules, with a fixed "now" of 2026-12-19 12:00 UTC.
describe.skipIf(!hasDb)('strict planning rules (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const trip = (b: object) =>
    request(app)
      .post('/api/v1/trips')
      .set(users.owner.auth)
      .send({ name: 'T', currency: 'INR', ...b });

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
  }, 60_000);
  beforeEach(async () => {
    g = await makeGroup(app, users); // 2027-03-10 → 2027-03-14
  });
  afterEach(() => vi.restoreAllMocks());

  it('trip dates: no past start, at least one night, at most 2 years ahead', async () => {
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-19T12:00:00Z'));
    expect((await trip({ startDate: '2026-12-18', endDate: '2026-12-22' })).status).toBe(400);
    expect((await trip({ startDate: '2026-12-19', endDate: '2026-12-19' })).status).toBe(400);
    expect((await trip({ startDate: '2029-01-01', endDate: '2029-01-04' })).status).toBe(400);
    expect((await trip({ startDate: '2026-12-19', endDate: '2026-12-20' })).status).toBe(201);
  });

  it("can't shrink dates around planned stops; a started trip can still be renamed", async () => {
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-19T12:00:00Z'));
    const url = `/api/v1/trips/${g.tripId}`;
    await request(app)
      .post(`${url}/itinerary/days/2027-03-14/items`)
      .set(users.owner.auth)
      .send({ title: 'Last day' });
    const shrink = await request(app)
      .patch(url)
      .set(users.owner.auth)
      .send({ endDate: '2027-03-12' });
    expect(shrink.status).toBe(409);
    expect(shrink.body.error.details[0].message).toMatch(/outside the new dates/);
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2027-03-12T12:00:00Z')); // mid-trip
    expect(
      (await request(app).patch(url).set(users.owner.auth).send({ name: 'Renamed' })).status,
    ).toBe(200);
    expect(
      (await request(app).patch(url).set(users.owner.auth).send({ startDate: '2027-03-11' }))
        .status,
    ).toBe(400);
  });

  it('itinerary: no past days, no overlaps, duration must match', async () => {
    const day = (d: string) => `/api/v1/trips/${g.tripId}/itinerary/days/${d}/items`;
    const a = await request(app)
      .post(day('2027-03-11'))
      .set(users.member.auth)
      .send({ title: 'A', startTime: '09:00', endTime: '11:00' });
    expect(a.status).toBe(201);
    const clash = await request(app)
      .post(day('2027-03-11'))
      .set(users.member.auth)
      .send({ title: 'B', startTime: '10:30', endTime: '12:00' });
    expect(clash.status).toBe(400);
    expect(clash.body.error.message).toMatch(/Overlaps with "A"/);
    expect(
      (
        await request(app)
          .post(day('2027-03-11'))
          .set(users.member.auth)
          .send({ title: 'C', startTime: '11:00', endTime: '12:00' })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(app)
          .post(day('2027-03-11'))
          .set(users.member.auth)
          .send({ title: 'D', startTime: '13:00', endTime: '14:00', durationMinutes: 90 })
      ).status,
    ).toBe(400);
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2027-03-13T12:00:00Z'));
    expect(
      (await request(app).post(day('2027-03-12')).set(users.member.auth).send({ title: 'late' }))
        .status,
    ).toBe(400);
  });

  it('destination dates must be inside the trip', async () => {
    const url = `/api/v1/trips/${g.tripId}/destinations`;
    const body = {
      place: { provider: 'manual', name: 'X', latitude: 1, longitude: 1 },
      title: 'X',
      category: 'food',
    };
    expect(
      (
        await request(app)
          .post(url)
          .set(users.member.auth)
          .send({ ...body, startDate: '2027-03-01' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post(url)
          .set(users.member.auth)
          .send({ ...body, startDate: '2027-03-11', endDate: '2027-03-12' })
      ).status,
    ).toBe(201);
  });
});
