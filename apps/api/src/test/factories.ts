import request from 'supertest';
import type { Express } from 'express';

// In-test factories only (TESTING_STRATEGY: no shared seed data).
let n = 0;
export type TestUser = { userId: string; token: string; auth: { Authorization: string } };

export async function makeUser(app: Express): Promise<TestUser> {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({
      email: `t${++n}-${Date.now()}@example.test`,
      password: 'a-long-test-passphrase',
      displayName: `User ${n}`,
    });
  if (res.status !== 201) throw new Error(`register failed ${res.status}`);
  const token = res.body.data.accessToken as string;
  return { userId: res.body.data.user.id, token, auth: { Authorization: `Bearer ${token}` } };
}

export const tripBody = {
  name: 'Test trip',
  startDate: '2027-03-10',
  endDate: '2027-03-14',
  currency: 'EUR',
};

export async function makeTrip(app: Express, owner: TestUser) {
  const res = await request(app).post('/api/v1/trips').set(owner.auth).send(tripBody);
  if (res.status !== 201) throw new Error(`trip failed ${res.status} ${JSON.stringify(res.body)}`);
  return {
    tripId: res.body.data.trip.id as string,
    ownerMemberId: res.body.data.membership.id as string,
  };
}

export async function invite(app: Express, tripId: string, by: TestUser, body: object = {}) {
  const res = await request(app)
    .post(`/api/v1/trips/${tripId}/invitations`)
    .set(by.auth)
    .send(body);
  if (res.status !== 201) throw new Error(`invite failed ${res.status}`);
  const token = (res.body.data.url as string).split('/join/')[1]!;
  return { token, id: res.body.data.invitation.id as string };
}

export async function join(app: Express, token: string, user: TestUser) {
  const res = await request(app).post(`/api/v1/invitations/${token}/accept`).set(user.auth);
  if (res.status !== 200)
    throw new Error(`accept failed ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.membership.id as string;
}

/** Trip with owner, one admin, one member. */
export async function makeGroup(
  app: Express,
  users: { owner: TestUser; admin: TestUser; member: TestUser },
) {
  const { tripId, ownerMemberId } = await makeTrip(app, users.owner);
  const adminMemberId = await join(
    app,
    (await invite(app, tripId, users.owner, { roleOnJoin: 'admin' })).token,
    users.admin,
  );
  const memberMemberId = await join(
    app,
    (await invite(app, tripId, users.owner)).token,
    users.member,
  );
  return { tripId, ownerMemberId, adminMemberId, memberMemberId };
}
