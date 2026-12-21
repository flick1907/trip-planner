import request from 'supertest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { config } from '../../lib/config.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, tripBody, type TestUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('itinerary legs (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
    Object.assign(config, { OSRM_URL: 'http://osrm.test' });
  }, 60_000);
  afterEach(() => vi.restoreAllMocks());

  it('routes consecutive placed stops, checks the day, and never invents times', async () => {
    const g = await makeGroup(app, users);
    const base = `/api/v1/trips/${g.tripId}`;
    const pin = async (name: string, latitude: number, longitude: number) =>
      (
        await request(app)
          .post(`${base}/destinations`)
          .set(users.owner.auth)
          .send({
            place: { provider: 'manual', name, latitude, longitude },
            title: name,
            category: 'sightseeing',
          })
      ).body.data.place.id as string;
    const d = tripBody.startDate;
    const add = (body: object) =>
      request(app)
        .post(`${base}/itinerary/days/${d}/items`)
        .set(users.owner.auth)
        .send(body)
        .expect(201);
    await add({
      title: 'Tea gardens',
      placeId: await pin('Tea gardens', 10.08, 77.06),
      startTime: '09:00',
      endTime: '11:00',
    });
    await add({ title: 'No place', startTime: '11:00', endTime: '11:15' });
    await add({
      title: 'Viewpoint',
      placeId: await pin('Viewpoint', 10.15, 77.1),
      startTime: '11:30',
      endTime: '12:30',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'Ok',
          routes: [
            {
              geometry: {
                coordinates: [
                  [77.06, 10.08],
                  [77.1, 10.15],
                ],
              },
              legs: [{ distance: 12_400, duration: 2_700 }],
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const r = await request(app).get(`${base}/itinerary/legs?date=${d}`).set(users.member.auth);
    expect(r.status).toBe(200);
    expect(fetchSpy.mock.calls[0]![0]).toContain(
      'http://osrm.test/route/v1/driving/77.06000,10.08000;77.10000,10.15000',
    );
    const day = r.body.data.days[0];
    expect(r.body.data).toMatchObject({ provider: 'osrm', liveTraffic: false });
    expect(day.legs).toEqual([
      expect.objectContaining({
        distanceM: 12_400,
        durationS: 2_700,
        status: 'ok',
        source: 'external_api',
      }),
    ]);
    expect(day.stopIds).toHaveLength(2);
    // 11:00 end + 45 min drive → 15 min late for 11:30
    expect(day.feasibility).toMatchObject({ level: 'overloaded', conflicts: [{ lateByMin: 15 }] });

    // Router down → no distance/time, no geometry (other coordinates so the cache misses)
    await add({ title: 'Lake', placeId: await pin('Lake', 10.2, 77.2) });
    fetchSpy.mockRejectedValue(new Error('down'));
    const down = (await request(app).get(`${base}/itinerary/legs?date=${d}`).set(users.member.auth))
      .body.data;
    expect(
      down.days[0].legs.every(
        (l: { durationS: unknown; status: string }) =>
          l.durationS === null && l.status === 'unavailable',
      ),
    ).toBe(true);
    expect(down.days[0].geometry).toBeNull();

    expect((await request(app).get(`${base}/itinerary/legs`).set(users.outsider.auth)).status).toBe(
      404,
    );
    expect(
      (await request(app).get(`${base}/itinerary/legs?date=nope`).set(users.member.auth)).status,
    ).toBe(400);
  });
});
