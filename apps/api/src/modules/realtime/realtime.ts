import type { Server as HttpServer } from 'node:http';
import {
  presenceViewSchema,
  SOCKET_PATH,
  tripJoinSchema,
  type LiveArea,
  type PresenceEntry,
  type PresenceEvent,
  type TripChangedEvent,
} from '@rendezvous/shared';
import { Server, type Socket } from 'socket.io';
import { clock } from '../../lib/clock.js';
import { config } from '../../lib/config.js';
import { uuidv7 } from '../../lib/id.js';
import { logger } from '../../lib/logger.js';
import { verifyAccessToken } from '../../lib/tokens.js';
import { membershipService } from '../membership/membership.service.js';

// REALTIME_COLLABORATION.md + D-035. One socket follows one trip at a time (the open trip page).
type Data = { userId: string; tripId?: string; memberId?: string; view?: string };
type Ack = (r: { ok: boolean; memberId?: string }) => void;
type ClientEvents = {
  'trip:join': (raw: unknown, ack?: Ack) => void;
  'presence:view': (raw: unknown) => void;
  'trip:leave': () => void;
};
type ServerEvents = {
  presence: (e: PresenceEvent) => void;
  'trip.changed': (e: TripChangedEvent) => void;
  'trip:evicted': (e: { tripId: string }) => void;
};
type LiveSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, Data>;

let io: Server<ClientEvents, ServerEvents, Record<string, never>, Data> | null = null;
const room = (tripId: string) => `trip:${tripId}`;
const fail = (e: unknown) => logger.warn({ err: e }, 'realtime');

async function broadcastPresence(tripId: string) {
  if (!io) return;
  const here = new Map<string, PresenceEntry>();
  for (const s of await io.in(room(tripId)).fetchSockets())
    if (s.data.tripId === tripId && s.data.memberId)
      here.set(s.data.memberId, { memberId: s.data.memberId, view: s.data.view ?? null });
  io.to(room(tripId)).emit('presence', { tripId, members: [...here.values()] });
}

function leaveTrip(socket: LiveSocket) {
  const { tripId } = socket.data;
  if (!tripId) return;
  void socket.leave(room(tripId));
  socket.data = { userId: socket.data.userId };
  void broadcastPresence(tripId).catch(fail);
}

export function attachRealtime(server: HttpServer) {
  io = new Server(server, {
    path: SOCKET_PATH,
    cors: { origin: config.CORS_ORIGINS, credentials: true },
    serveClient: false,
  });
  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth?.token;
    void (typeof token === 'string' ? verifyAccessToken(token) : Promise.resolve(null)).then(
      (userId) => {
        if (!userId) return next(new Error('unauthorized'));
        socket.data = { userId };
        next();
      },
    );
  });
  io.on('connection', (socket) => {
    // Membership is resolved server-side on every join (AUTH rule 6); non-members get a bare "no".
    socket.on('trip:join', (raw, ack) => {
      const reply: Ack = (r) => typeof ack === 'function' && ack(r);
      const p = tripJoinSchema.safeParse(raw);
      if (!p.success) return reply({ ok: false });
      membershipService
        .findActiveMember(p.data.tripId, socket.data.userId)
        .then(async (member) => {
          if (!member) return reply({ ok: false });
          if (socket.data.tripId !== p.data.tripId) leaveTrip(socket);
          socket.data = {
            ...socket.data,
            tripId: p.data.tripId,
            memberId: member.id,
            view: p.data.view,
          };
          await socket.join(room(p.data.tripId));
          reply({ ok: true, memberId: member.id });
          await broadcastPresence(p.data.tripId);
        })
        .catch(fail);
    });
    socket.on('presence:view', (raw) => {
      const p = presenceViewSchema.safeParse(raw);
      if (!p.success || !socket.data.tripId) return;
      socket.data.view = p.data.view;
      void broadcastPresence(socket.data.tripId).catch(fail);
    });
    socket.on('trip:leave', () => leaveTrip(socket));
    socket.on('disconnect', () => {
      if (socket.data.tripId) void broadcastPresence(socket.data.tripId).catch(fail);
    });
  });
  return io;
}

/** Fan-out after a committed write. Never throws: a failed emit must not fail the request. */
export function emitTripChange(tripId: string, area: LiveArea, actorMemberId: string | null) {
  if (!io) return;
  const event: TripChangedEvent = {
    id: uuidv7(),
    type: 'trip.changed',
    tripId,
    area,
    actorMemberId,
    occurredAt: clock.now().toISOString(),
  };
  io.to(room(tripId)).emit('trip.changed', event);
  if (area === 'members') void evictFormerMembers(tripId).catch(fail);
}

/** REALTIME doc: a member who left or was removed stops receiving the trip's events. */
async function evictFormerMembers(tripId: string) {
  // shortcut: local sockets only (single API instance, as the doc assumes); multi-instance needs the Redis adapter.
  for (const s of io?.sockets.sockets.values() ?? []) {
    if (s.data.tripId !== tripId) continue;
    if (await membershipService.findActiveMember(tripId, s.data.userId)) continue;
    s.emit('trip:evicted', { tripId });
    leaveTrip(s);
  }
}
