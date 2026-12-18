import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { hasDb, resetDb } from '../../test/db.js';
import { invite, makeGroup, makeTrip, makeUser, type TestUser } from '../../test/factories.js';

/**
 * Role × endpoint matrix (TESTING_STRATEGY §Auth/authz), from AUTH_AND_PERMISSIONS.md.
 * X = authenticated non-member → always 404.
 */
type Role = 'owner' | 'admin' | 'member' | 'outsider';
type Group = Awaited<ReturnType<typeof makeGroup>> & { inviteId: string };
type Case = {
  name: string;
  call: (g: Group) => { method: 'get' | 'post' | 'patch' | 'delete'; path: string; body?: object };
  expect: Record<Role, number>;
  mutates?: boolean; // needs a fresh trip per role
};

const cases: Case[] = [
  {
    name: 'GET trip',
    call: (g) => ({ method: 'get', path: `/trips/${g.tripId}` }),
    expect: { owner: 200, admin: 200, member: 200, outsider: 404 },
  },
  {
    name: 'GET members',
    call: (g) => ({ method: 'get', path: `/trips/${g.tripId}/members` }),
    expect: { owner: 200, admin: 200, member: 200, outsider: 404 },
  },
  {
    name: 'PATCH trip',
    call: (g) => ({ method: 'patch', path: `/trips/${g.tripId}`, body: { description: 'x' } }),
    expect: { owner: 200, admin: 200, member: 403, outsider: 404 },
  },
  {
    name: 'GET invitations',
    call: (g) => ({ method: 'get', path: `/trips/${g.tripId}/invitations` }),
    expect: { owner: 200, admin: 200, member: 403, outsider: 404 },
  },
  {
    name: 'POST invitation',
    call: (g) => ({ method: 'post', path: `/trips/${g.tripId}/invitations`, body: {} }),
    expect: { owner: 201, admin: 201, member: 403, outsider: 404 },
  },
  {
    name: 'POST admin invitation',
    call: (g) => ({
      method: 'post',
      path: `/trips/${g.tripId}/invitations`,
      body: { roleOnJoin: 'admin' },
    }),
    expect: { owner: 201, admin: 403, member: 403, outsider: 404 },
  },
  {
    name: 'archive',
    mutates: true,
    call: (g) => ({ method: 'post', path: `/trips/${g.tripId}/archive` }),
    expect: { owner: 200, admin: 403, member: 403, outsider: 404 },
  },
  {
    name: 'transfer ownership',
    mutates: true,
    call: (g) => ({
      method: 'post',
      path: `/trips/${g.tripId}/transfer-ownership`,
      body: { memberId: g.memberMemberId },
    }),
    expect: { owner: 200, admin: 403, member: 403, outsider: 404 },
  },
  {
    name: 'promote member',
    mutates: true,
    call: (g) => ({
      method: 'patch',
      path: `/trips/${g.tripId}/members/${g.memberMemberId}`,
      body: { role: 'admin' },
    }),
    expect: { owner: 200, admin: 403, member: 403, outsider: 404 },
  },
  {
    name: 'remove admin',
    mutates: true,
    call: (g) => ({ method: 'delete', path: `/trips/${g.tripId}/members/${g.adminMemberId}` }),
    expect: { owner: 204, admin: 204 /* self = leave */, member: 403, outsider: 404 },
  },
  {
    name: 'remove member',
    mutates: true,
    call: (g) => ({ method: 'delete', path: `/trips/${g.tripId}/members/${g.memberMemberId}` }),
    expect: { owner: 204, admin: 204, member: 204 /* self = leave */, outsider: 404 },
  },
  {
    name: 'revoke invitation',
    mutates: true,
    call: (g) => ({ method: 'delete', path: `/trips/${g.tripId}/invitations/${g.inviteId}` }),
    expect: { owner: 204, admin: 204, member: 403, outsider: 404 },
  },
];

describe.skipIf(!hasDb)('authorisation matrix', () => {
  const app = createApp();
  let users: Record<Role, TestUser>;
  let shared: Group;

  const freshGroup = async (): Promise<Group> => {
    const g = await makeGroup(app, users);
    return { ...g, inviteId: (await invite(app, g.tripId, users.owner)).id };
  };

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
    shared = await freshGroup();
  }, 60_000);

  for (const c of cases)
    for (const role of ['owner', 'admin', 'member', 'outsider'] as const)
      it(`${c.name} as ${role} → ${c.expect[role]}`, async () => {
        const g = c.mutates ? await freshGroup() : shared;
        const { method, path, body } = c.call(g);
        let req = request(app)[method](`/api/v1${path}`).set(users[role].auth);
        if (body) req = req.send(body);
        const res = await req;
        expect(res.status, JSON.stringify(res.body)).toBe(c.expect[role]);
      }, 30_000);

  it('unauthenticated → 401 on trip routes', async () => {
    expect((await request(app).get(`/api/v1/trips/${shared.tripId}`)).status).toBe(401);
  });

  it('non-UUID ids → 404', async () => {
    const r1 = await request(app).get('/api/v1/trips/not-a-uuid').set(users.owner.auth);
    const r2 = await request(app)
      .delete(`/api/v1/trips/${shared.tripId}/members/nope`)
      .set(users.owner.auth);
    expect([r1.status, r2.status]).toEqual([404, 404]);
  });

  describe('cross-trip IDOR', () => {
    it("trip B's owner cannot touch trip A's members or invitations via trip B", async () => {
      const b = await makeTrip(app, users.outsider);
      const base = `/api/v1/trips/${b.tripId}`;
      const auth = users.outsider.auth;
      const results = await Promise.all([
        request(app)
          .patch(`${base}/members/${shared.memberMemberId}`)
          .set(auth)
          .send({ role: 'admin' }),
        request(app).delete(`${base}/members/${shared.memberMemberId}`).set(auth),
        request(app).delete(`${base}/invitations/${shared.inviteId}`).set(auth),
        request(app)
          .post(`${base}/transfer-ownership`)
          .set(auth)
          .send({ memberId: shared.memberMemberId }),
      ]);
      expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404]);
      const members = await request(app)
        .get(`/api/v1/trips/${shared.tripId}/members`)
        .set(users.owner.auth);
      expect(
        members.body.data.find((m: { id: string }) => m.id === shared.memberMemberId).status,
      ).toBe('active');
    });
  });
});
