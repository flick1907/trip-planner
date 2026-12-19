import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { clock } from '../../lib/clock.js';
import { db } from '../../lib/db.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';

const NOW = new Date('2026-12-19T12:00:00Z');

describe.skipIf(!hasDb)('polls (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const url = (p = '') => `/api/v1/trips/${g.tripId}/polls${p}`;
  const poll = (u: TestUser, extra: object = {}) =>
    request(app)
      .post(url())
      .set(u.auth)
      .send({
        type: 'restaurant',
        title: 'Dinner?',
        options: [{ label: 'Tapas' }, { label: 'Sushi' }, { label: 'Pizza' }],
        ...extra,
      });
  const vote = (u: TestUser, id: string, optionId: string) =>
    request(app)
      .put(url(`/${id}/vote`))
      .set(u.auth)
      .send({ optionId });

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
  }, 60_000);
  beforeEach(async () => {
    vi.spyOn(clock, 'now').mockReturnValue(NOW);
    g = await makeGroup(app, users);
  });
  afterEach(() => vi.restoreAllMocks());

  it('validates options and deadlines strictly', async () => {
    expect((await poll(users.member, { options: [{ label: 'Only one' }] })).status).toBe(400);
    expect(
      (await poll(users.member, { options: [{ label: 'Same' }, { label: 'same ' }] })).status,
    ).toBe(400);
    expect((await poll(users.member, { deadline: '2026-12-19T12:01:00Z' })).status).toBe(400); // < 5 min
    expect((await poll(users.member, { deadline: '2027-04-01T00:00:00Z' })).status).toBe(400); // after trip end
    expect((await poll(users.member, { deadline: '2026-12-20T12:00:00Z' })).status).toBe(201);
  });

  it('one vote per member, changeable; concurrent duplicates collapse to one row', async () => {
    const p = (await poll(users.member)).body.data;
    const [a, b] = p.options;
    const rs = await Promise.all([
      vote(users.member, p.id, a.id),
      vote(users.member, p.id, b.id),
      vote(users.member, p.id, a.id),
    ]);
    expect(rs.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    expect(await db.vote.count({ where: { pollId: p.id } })).toBe(1);
    const changed = await vote(users.member, p.id, b.id);
    expect(changed.body.data).toMatchObject({ myVoteOptionId: b.id, totalVotes: 1 });
  });

  it('non-members get 404; foreign option is rejected', async () => {
    const p = (await poll(users.member)).body.data;
    expect((await vote(users.outsider, p.id, p.options[0].id)).status).toBe(404);
    expect((await vote(users.member, p.id, '01900000-0000-7000-8000-000000000000')).status).toBe(
      400,
    );
  });

  it('after_close hides tallies until close; deadline closes lazily at the boundary', async () => {
    const p = (
      await poll(users.member, {
        resultsVisibility: 'after_close',
        deadline: '2026-12-19T13:00:00Z',
      })
    ).body.data;
    const v = await vote(users.admin, p.id, p.options[0].id);
    expect(v.body.data.totalVotes).toBeNull();
    expect(v.body.data.options[0].votes).toBeNull();
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-19T12:59:59Z'));
    expect((await vote(users.member, p.id, p.options[1].id)).status).toBe(200);
    vi.spyOn(clock, 'now').mockReturnValue(new Date('2026-12-19T13:00:00Z'));
    expect((await vote(users.owner, p.id, p.options[1].id)).body.error.code).toBe('POLL_CLOSED');
    const after = (
      await request(app)
        .get(url(`/${p.id}`))
        .set(users.member.auth)
    ).body.data;
    expect(after).toMatchObject({ status: 'closed', totalVotes: 2 });
    expect(after.leaders).toHaveLength(2); // tie → human decides
  });

  it('anonymous polls never reveal voters', async () => {
    const p = (await poll(users.member, { anonymous: true })).body.data;
    const r = await vote(users.admin, p.id, p.options[0].id);
    expect(r.body.data.options[0]).toMatchObject({ votes: 1, voterMemberIds: null });
  });

  it('only organisers decide, only on closed polls; decision confirms the destination', async () => {
    const dest = (
      await request(app)
        .post(`/api/v1/trips/${g.tripId}/destinations`)
        .set(users.member.auth)
        .send({
          place: { provider: 'manual', name: 'Lisbon', latitude: 38.7, longitude: -9.1 },
          title: 'Lisbon',
          category: 'sightseeing',
        })
    ).body.data;
    const p = (
      await poll(users.member, {
        type: 'destination',
        options: [{ label: 'Lisbon', destinationId: dest.id }, { label: 'Porto' }],
      })
    ).body.data;
    await vote(users.member, p.id, p.options[0].id);
    const decide = (u: TestUser) =>
      request(app)
        .post(url(`/${p.id}/decision`))
        .set(u.auth)
        .send({ chosenOptionId: p.options[0].id });
    expect((await decide(users.owner)).status).toBe(409); // still open
    expect(
      (
        await request(app)
          .post(url(`/${p.id}/close`))
          .set(users.member.auth)
      ).status,
    ).toBe(200); // creator may close
    expect((await decide(users.member)).status).toBe(403);
    const d = await decide(users.admin);
    expect(d.status).toBe(200);
    expect(d.body.data.decision).toMatchObject({
      chosenOptionId: p.options[0].id,
      provenance: 'confirmed',
    });
    expect((await decide(users.owner)).status).toBe(409); // once only
    expect((await db.destination.findUnique({ where: { id: dest.id } }))!.status).toBe('confirmed');
    expect(
      (
        await request(app)
          .delete(url(`/${p.id}`))
          .set(users.owner.auth)
      ).status,
    ).toBe(409);
  });

  it("members can't close or cancel others' polls", async () => {
    const p = (await poll(users.admin)).body.data;
    expect(
      (
        await request(app)
          .post(url(`/${p.id}/close`))
          .set(users.member.auth)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(url(`/${p.id}`))
          .set(users.member.auth)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(url(`/${p.id}`))
          .set(users.owner.auth)
      ).status,
    ).toBe(204);
  });
});
