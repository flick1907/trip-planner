import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SOCKET_PATH, type PresenceEvent, type TripChangedEvent } from '@rendezvous/shared';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { hasDb, resetDb } from '../../test/db.js';
import { makeGroup, makeUser, type TestUser } from '../../test/factories.js';
import { attachRealtime } from './realtime.js';

// REALTIME_COLLABORATION §Testing: A edits → B receives; outsiders can't join; removed members are evicted.
describe.skipIf(!hasDb)('realtime (Postgres + sockets)', () => {
  const app = createApp();
  let server: Server;
  let url: string;
  const sockets: Socket[] = [];
  let users: { owner: TestUser; admin: TestUser; member: TestUser; outsider: TestUser };

  const client = (u: TestUser) => {
    const s = connect(url, {
      path: SOCKET_PATH,
      auth: { token: u.token },
      transports: ['websocket'],
    });
    sockets.push(s);
    return s;
  };
  const join = (s: Socket, tripId: string, view?: string) =>
    s.emitWithAck('trip:join', { tripId, view }) as Promise<{ ok: boolean; memberId?: string }>;
  const next = <T>(s: Socket, event: string, pred: (e: T) => boolean = () => true) =>
    new Promise<T>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`no ${event}`)), 5000);
      const h = (e: T) => {
        if (!pred(e)) return;
        clearTimeout(t);
        s.off(event, h);
        resolve(e);
      };
      s.on(event, h);
    });

  beforeAll(async () => {
    await resetDb();
    const [owner, admin, member, outsider] = await Promise.all(
      [1, 2, 3, 4].map(() => makeUser(app)),
    );
    users = { owner: owner!, admin: admin!, member: member!, outsider: outsider! };
    server = createServer(app);
    attachRealtime(server);
    await new Promise<void>((r) => server.listen(0, r));
    url = `http://localhost:${(server.address() as AddressInfo).port}`;
  }, 60_000);

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await new Promise((r) => server.close(r));
  });

  it('rejects a bad token at the handshake', async () => {
    const s = connect(url, {
      path: SOCKET_PATH,
      auth: { token: 'nope' },
      transports: ['websocket'],
    });
    sockets.push(s);
    const err = await new Promise<Error>((r) => s.once('connect_error', r));
    expect(err.message).toBe('unauthorized');
  });

  it('fans out writes and presence to members only, then evicts a removed member', async () => {
    const g = await makeGroup(app, users);
    const a = client(users.owner);
    const b = client(users.member);
    const x = client(users.outsider);

    expect(await join(x, g.tripId)).toEqual({ ok: false });
    expect(await join(x, 'not-a-uuid')).toEqual({ ok: false });
    expect(await join(a, g.tripId, 'itinerary')).toEqual({ ok: true, memberId: g.ownerMemberId });

    const both = next<PresenceEvent>(a, 'presence', (e) => e.members.length === 2);
    expect((await join(b, g.tripId, 'map')).ok).toBe(true);
    expect((await both).members).toEqual(
      expect.arrayContaining([
        { memberId: g.ownerMemberId, view: 'itinerary' },
        { memberId: g.memberMemberId, view: 'map' },
      ]),
    );

    let outsiderGot = false;
    x.on('trip.changed', () => (outsiderGot = true));
    const changed = next<TripChangedEvent>(b, 'trip.changed');
    const res = await request(app)
      .patch(`/api/v1/trips/${g.tripId}`)
      .set(users.owner.auth)
      .send({ name: 'Renamed live' });
    expect(res.status).toBe(200);
    expect(await changed).toMatchObject({
      type: 'trip.changed',
      tripId: g.tripId,
      area: 'trip',
      actorMemberId: g.ownerMemberId,
    });

    // A rejected write (member can't rename) sends nothing.
    let extra = 0;
    b.on('trip.changed', () => extra++);
    const denied = await request(app)
      .patch(`/api/v1/trips/${g.tripId}`)
      .set(users.member.auth)
      .send({ name: 'Nope' });
    expect(denied.status).toBe(403);

    const evicted = next<{ tripId: string }>(b, 'trip:evicted');
    const alone = next<PresenceEvent>(a, 'presence', (e) => e.members.length === 1);
    const rm = await request(app)
      .delete(`/api/v1/trips/${g.tripId}/members/${g.memberMemberId}`)
      .set(users.owner.auth);
    expect(rm.status).toBe(204);
    expect(await evicted).toEqual({ tripId: g.tripId });
    expect((await alone).members).toEqual([{ memberId: g.ownerMemberId, view: 'itinerary' }]);
    expect(extra).toBe(1); // only the "members" change, before eviction
    expect(outsiderGot).toBe(false);
  });
});
