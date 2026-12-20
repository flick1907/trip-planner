import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';

describe.skipIf(!hasDb)('expenses, balances, settlements (Postgres)', () => {
  const app = createApp();
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };
  let g: Awaited<ReturnType<typeof makeGroup>>;
  const url = (p: string) => `/api/v1/trips/${g.tripId}${p}`;
  const today = new Date().toISOString().slice(0, 10);
  const add = (u: TestUser, body: Record<string, unknown>) =>
    request(app)
      .post(url('/expenses'))
      .set(u.auth)
      .send({ expenseDate: today, splitMode: 'equal', ...body });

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

  it('splits exactly, balances sum to zero, and suggests who pays whom', async () => {
    const all = [g.ownerMemberId, g.adminMemberId, g.memberMemberId].map((memberId) => ({
      memberId,
    }));
    const r = await add(users.owner, {
      title: 'Villa',
      amountMinor: 1000,
      paidByMemberId: g.ownerMemberId,
      participants: all,
      category: 'accommodation',
    });
    expect(r.status).toBe(201);
    expect(
      r.body.data.shares.reduce((s: number, x: { shareMinor: number }) => s + x.shareMinor, 0),
    ).toBe(1000);
    expect(r.body.data.currency).toBe('EUR');

    const b = (await request(app).get(url('/balances')).set(users.member.auth)).body.data;
    expect(b.balances.reduce((s: number, x: { netMinor: number }) => s + x.netMinor, 0)).toBe(0);
    expect(b.totals).toMatchObject({ spentMinor: 1000, byCategory: { accommodation: 1000 } });
    expect(b.totals.myShareMinor).toBeGreaterThanOrEqual(333);
    expect(b.suggestedTransfers).toHaveLength(2);
    expect(
      b.suggestedTransfers.every((t: { toMemberId: string }) => t.toMemberId === g.ownerMemberId),
    ).toBe(true);
  });

  it('validates splits at the boundary with field paths', async () => {
    const r = await add(users.member, {
      title: 'Dinner',
      amountMinor: 900,
      paidByMemberId: g.memberMemberId,
      splitMode: 'exact',
      participants: [
        { memberId: g.memberMemberId, value: 400 },
        { memberId: g.ownerMemberId, value: 400 },
      ],
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body.error.details)).toContain('participants');
    const future = await add(users.member, {
      title: 'x',
      amountMinor: 1,
      paidByMemberId: g.memberMemberId,
      participants: [{ memberId: g.memberMemberId }],
      expenseDate: '2099-01-01',
    });
    expect(future.status).toBe(400);
    expect(
      (
        await add(users.outsider, {
          title: 'x',
          amountMinor: 1,
          paidByMemberId: g.memberMemberId,
          participants: [{ memberId: g.memberMemberId }],
        })
      ).status,
    ).toBe(404);
  });

  it('settle up: payer records, receiver confirms, overpay is refused', async () => {
    await add(users.owner, {
      title: 'Taxi',
      amountMinor: 600,
      paidByMemberId: g.ownerMemberId,
      participants: [{ memberId: g.ownerMemberId }, { memberId: g.memberMemberId }],
    });
    // member owes owner 300
    const tooMuch = await request(app)
      .post(url('/settlements'))
      .set(users.member.auth)
      .send({ fromMemberId: g.memberMemberId, toMemberId: g.ownerMemberId, amountMinor: 301 });
    expect(tooMuch.status).toBe(409);
    const forOther = await request(app)
      .post(url('/settlements'))
      .set(users.member.auth)
      .send({ fromMemberId: g.adminMemberId, toMemberId: g.ownerMemberId, amountMinor: 1 });
    expect(forOther.status).toBe(403);

    const s = await request(app)
      .post(url('/settlements'))
      .set(users.member.auth)
      .send({ fromMemberId: g.memberMemberId, toMemberId: g.ownerMemberId, amountMinor: 300 });
    expect(s.status).toBe(201);
    expect(s.body.data.status).toBe('pending');
    // pending doesn't count
    let b = (await request(app).get(url('/balances')).set(users.owner.auth)).body.data;
    expect(b.suggestedTransfers).toHaveLength(1);
    // only the receiver (or an organiser) confirms
    expect(
      (
        await request(app)
          .post(url(`/settlements/${s.body.data.id}/confirm`))
          .set(users.member.auth)
      ).status,
    ).toBe(403);
    const c = await request(app)
      .post(url(`/settlements/${s.body.data.id}/confirm`))
      .set(users.owner.auth);
    expect(c.body.data.status).toBe('confirmed');
    b = (await request(app).get(url('/balances')).set(users.owner.auth)).body.data;
    expect(b.suggestedTransfers).toHaveLength(0);
    expect(
      (
        await request(app)
          .post(url(`/settlements/${s.body.data.id}/confirm`))
          .set(users.owner.auth)
      ).status,
    ).toBe(409);
  });

  it('void: creator or organiser only; voided spend leaves balances; history kept', async () => {
    const e = (
      await add(users.member, {
        title: 'Snacks',
        amountMinor: 200,
        paidByMemberId: g.memberMemberId,
        participants: [{ memberId: g.memberMemberId }, { memberId: g.ownerMemberId }],
      })
    ).body.data;
    expect(
      (
        await request(app)
          .post(url(`/expenses/${e.id}/void`))
          .set(users.admin.auth)
      ).status,
    ).toBe(200);
    const again = await add(users.owner, {
      title: 'Fuel',
      amountMinor: 200,
      paidByMemberId: g.ownerMemberId,
      participants: [{ memberId: g.ownerMemberId }],
    });
    expect(
      (
        await request(app)
          .post(url(`/expenses/${again.body.data.id}/void`))
          .set(users.member.auth)
      ).status,
    ).toBe(403);
    const b = (await request(app).get(url('/balances')).set(users.owner.auth)).body.data;
    expect(b.totals.spentMinor).toBe(200);
    const list = (await request(app).get(url('/expenses')).set(users.owner.auth)).body.data;
    expect(list.map((x: { status: string }) => x.status).sort()).toEqual(['active', 'voided']);
  });
});
