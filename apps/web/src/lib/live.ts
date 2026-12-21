import { SOCKET_PATH } from '@rendezvous/shared';
import { io, type Socket } from 'socket.io-client';
import { getAccessToken, refreshAccessToken } from './api';

// One socket per tab (REALTIME_COLLABORATION.md). It only listens; every write still goes through REST.
let socket: Socket | null = null;

export function liveSocket() {
  if (socket) return socket;
  const s = io({ path: SOCKET_PATH, auth: (cb) => cb({ token: getAccessToken() }) });
  // The server refuses an expired access token; refresh once and retry (Socket.IO won't on its own).
  s.on('connect_error', (e) => {
    if (e.message === 'unauthorized')
      void refreshAccessToken().then((ok) => ok && socket === s && s.connect());
  });
  return (socket = s);
}

export function disconnectLive() {
  socket?.disconnect();
  socket = null;
}
