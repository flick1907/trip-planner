import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { db } from '../../lib/db.js';
import { sha256 } from '../../lib/tokens.js';
import { hasDb, resetDb } from '../../test/db.js';
import { invite, join, makeTrip, makeUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('trips, members, invitations (Postgres)', () => {
  const app = createApp();
  beforeEach(resetDb);

  it('create trip → caller is the single owner; list shows it with counts', async () => {
    const u = await makeUser(app);
    const { tripId } = await makeTrip(app, u);
    const list = await request(app).get('/api/v1/trips').set(u.auth);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({
      trip: { id: tripId, status: 'planning' },
      membership: { role: 'owner' },
      counts: { members: 1 },
    });
    const audit = await db.auditEvent.findMany({ where: { tripId } });
    expect(audit.map((a) => a.action)).toContain('trip.create');
  });

  it('rejects invalid trip input', async () => {
    const u = await makeUser(app);
    const res = await request(app)
      .post('/api/v1/trips')
      .set(u.auth)
      .send({ name: 'x', startDate: '2027-03-10', endDate: '2027-03-01', currency: 'EUR' });
    expect(res.status).toBe(400);
  });

  it('PATCH re-checks merged date range', async () => {
    const u = await makeUser(app);
    const { tripId } = await makeTrip(app, u);
    const r1 = await request(app)
      .patch(`/api/v1/trips/${tripId}`)
      .set(u.auth)
      .send({ endDate: '2027-03-01' });
    const r2 = await request(app)
      .patch(`/api/v1/trips/${tripId}`)
      .set(u.auth)
      .send({ endDate: '2027-07-01' });
    expect([r1.status, r2.status]).toEqual([400, 400]);
  });

  it('DB allows only one active owner per trip', async () => {
    const [a, b] = await Promise.all([makeUser(app), makeUser(app)]);
    const { tripId } = await makeTrip(app, a);
    await expect(
      db.tripMember.create({
        data: { id: crypto.randomUUID(), tripId, userId: b.userId, role: 'owner' },
      }),
    ).rejects.toThrow();
  });

  it('audit_events is append-only', async () => {
    const u = await makeUser(app);
    const { tripId } = await makeTrip(app, u);
    await expect(
      db.auditEvent.updateMany({ where: { tripId }, data: { action: 'x' } }),
    ).rejects.toThrow();
    await expect(db.auditEvent.deleteMany({ where: { tripId } })).rejects.toThrow();
  });

  describe('invitations', () => {
    it('token is shown once and stored only as SHA-256', async () => {
      const u = await makeUser(app);
      const { tripId } = await makeTrip(app, u);
      const { token, id } = await invite(app, tripId, u);
      const row = await db.tripInvitation.findUniqueOrThrow({ where: { id } });
      expect(row.tokenHash).toBe(sha256(token));
      const list = await request(app).get(`/api/v1/trips/${tripId}/invitations`).set(u.auth);
      expect(JSON.stringify(list.body)).not.toContain(token);
    });

    it('preview shows trip + organiser; invalid tokens share one shape', async () => {
      const u = await makeUser(app);
      const { tripId } = await makeTrip(app, u);
      const { token, id } = await invite(app, tripId, u);
      const ok = await request(app).get(`/api/v1/invitations/${token}`);
      expect(ok.body.data).toEqual({
        tripName: 'Test trip',
        organiserName: expect.stringMatching(/^User/),
        status: 'pending',
      });

      await request(app).delete(`/api/v1/trips/${tripId}/invitations/${id}`).set(u.auth);
      const revoked = await request(app).get(`/api/v1/invitations/${token}`);
      const unknown = await request(app).get('/api/v1/invitations/does-not-exist');
      for (const r of [revoked, unknown]) {
        expect(r.status).toBe(410);
        expect(Object.keys(r.body.error).sort()).toEqual(['code', 'message', 'requestId']);
      }
    });

    it('expired invitation is rejected (boundary: expiresAt = now)', async () => {
      const [o, j] = await Promise.all([makeUser(app), makeUser(app)]);
      const { tripId } = await makeTrip(app, o);
      const { token, id } = await invite(app, tripId, o);
      await db.tripInvitation.update({ where: { id }, data: { expiresAt: new Date() } });
      const res = await request(app).post(`/api/v1/invitations/${token}/accept`).set(j.auth);
      expect(res.status).toBe(410);
      expect(res.body.error.code).toBe('INVITATION_INVALID');
    });

    it('max_uses=1 with parallel accepts → exactly one joins', async () => {
      const o = await makeUser(app);
      const joiners = await Promise.all([1, 2, 3].map(() => makeUser(app)));
      const { tripId } = await makeTrip(app, o);
      const { token, id } = await invite(app, tripId, o, { maxUses: 1 });
      const results = await Promise.all(
        joiners.map((j) => request(app).post(`/api/v1/invitations/${token}/accept`).set(j.auth)),
      );
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      for (const r of results.filter((r) => r.status !== 200))
        expect([409, 410]).toContain(r.status);
      const row = await db.tripInvitation.findUniqueOrThrow({ where: { id } });
      expect(row).toMatchObject({ useCount: 1, status: 'accepted' });
      expect(await db.tripMember.count({ where: { tripId } })).toBe(2);
    }, 30_000);

    it('accept is idempotent for an existing member (no use consumed)', async () => {
      const [o, j] = await Promise.all([makeUser(app), makeUser(app)]);
      const { tripId } = await makeTrip(app, o);
      const { token, id } = await invite(app, tripId, o, { maxUses: 2 });
      const m1 = await join(app, token, j);
      const m2 = await join(app, token, j);
      expect(m1).toBe(m2);
      expect((await db.tripInvitation.findUniqueOrThrow({ where: { id } })).useCount).toBe(1);
    });

    it('accept requires sign-in', async () => {
      const o = await makeUser(app);
      const { tripId } = await makeTrip(app, o);
      const { token } = await invite(app, tripId, o);
      expect((await request(app).post(`/api/v1/invitations/${token}/accept`)).status).toBe(401);
    });
  });

  describe('leave / remove / transfer', () => {
    it('owner cannot leave until ownership is transferred', async () => {
      const [o, j] = await Promise.all([makeUser(app), makeUser(app)]);
      const { tripId, ownerMemberId } = await makeTrip(app, o);
      const jm = await join(app, (await invite(app, tripId, o)).token, j);
      const leave = await request(app)
        .delete(`/api/v1/trips/${tripId}/members/${ownerMemberId}`)
        .set(o.auth);
      expect(leave.status).toBe(409);
      const t = await request(app)
        .post(`/api/v1/trips/${tripId}/transfer-ownership`)
        .set(o.auth)
        .send({ memberId: jm });
      expect(t.status).toBe(200);
      expect(t.body.data.newOwner.role).toBe('owner');
      expect(t.body.data.previousOwner.role).toBe('admin');
      expect(
        (await request(app).delete(`/api/v1/trips/${tripId}/members/${ownerMemberId}`).set(o.auth))
          .status,
      ).toBe(204);
    });

    it('removed member loses access immediately and cannot rejoin by link; a leaver can', async () => {
      const [o, r, l] = await Promise.all([makeUser(app), makeUser(app), makeUser(app)]);
      const { tripId } = await makeTrip(app, o);
      const { token } = await invite(app, tripId, o);
      const rm = await join(app, token, r);
      const lm = await join(app, token, l);
      expect(
        (await request(app).delete(`/api/v1/trips/${tripId}/members/${rm}`).set(o.auth)).status,
      ).toBe(204);
      expect(
        (await request(app).delete(`/api/v1/trips/${tripId}/members/${lm}`).set(l.auth)).status,
      ).toBe(204);
      expect((await request(app).get(`/api/v1/trips/${tripId}`).set(r.auth)).status).toBe(404);
      expect(
        (await request(app).post(`/api/v1/invitations/${token}/accept`).set(r.auth)).status,
      ).toBe(410);
      expect(await join(app, token, l)).toBe(lm); // same row reactivated, history kept
      const members = await request(app).get(`/api/v1/trips/${tripId}/members`).set(o.auth);
      expect(members.body.data.map((m: { status: string }) => m.status).sort()).toEqual([
        'active',
        'active',
        'removed',
      ]);
    });

    it('archived trip: no edits, no new invites, links stop working', async () => {
      const [o, j] = await Promise.all([makeUser(app), makeUser(app)]);
      const { tripId } = await makeTrip(app, o);
      const { token } = await invite(app, tripId, o);
      expect(
        (await request(app).post(`/api/v1/trips/${tripId}/archive`).set(o.auth)).body.data.trip
          .status,
      ).toBe('archived');
      expect(
        (await request(app).patch(`/api/v1/trips/${tripId}`).set(o.auth).send({ name: 'y' }))
          .status,
      ).toBe(409);
      expect(
        (await request(app).post(`/api/v1/trips/${tripId}/invitations`).set(o.auth).send({}))
          .status,
      ).toBe(409);
      expect(
        (await request(app).post(`/api/v1/invitations/${token}/accept`).set(j.auth)).status,
      ).toBe(410);
    });
  });
});
