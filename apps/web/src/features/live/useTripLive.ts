import type { PresenceEvent, PresenceEntry, TripChangedEvent } from '@rendezvous/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { liveSocket } from '@/lib/live';

export const TOAST_MS = 6500;

export type LiveStatus = 'connecting' | 'live' | 'offline';

/**
 * Joins the trip's live room: other members' writes refresh this trip's queries, and we learn
 * who else has the trip open. Own writes already refresh via their mutations, so they don't toast.
 */
export function useTripLive(tripId: string, view: string) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [activity, setActivity] = useState<TripChangedEvent[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const viewRef = useRef(view);

  useEffect(() => {
    const s = liveSocket();
    const seen = new Set<string>();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let joinedOnce = false;
    let mine: string | null = null;
    const refresh = () => void qc.invalidateQueries({ queryKey: ['trip', tripId] });
    const join = async () => {
      const r = (await s.emitWithAck('trip:join', { tripId, view: viewRef.current })) as {
        ok: boolean;
        memberId?: string;
      };
      if (!r.ok) return setStatus('offline');
      mine = r.memberId ?? null;
      setMe(mine);
      setStatus('live');
      if (joinedOnce) refresh(); // missed events while away: refetch (REALTIME §Reconnection)
      joinedOnce = true;
    };
    const onConnect = () => void join();
    const onDisconnect = () => setStatus('offline');
    const onPresence = (e: PresenceEvent) => e.tripId === tripId && setPresence(e.members);
    const onEvicted = (e: { tripId: string }) => e.tripId === tripId && refresh();
    const onChanged = (e: TripChangedEvent) => {
      if (e.tripId !== tripId || seen.has(e.id)) return;
      seen.add(e.id);
      refresh();
      if (e.area === 'trip' || e.area === 'members')
        void qc.invalidateQueries({ queryKey: ['trips'] });
      if (e.actorMemberId === mine) return;
      setActivity((a) => [e, ...a].slice(0, 3));
      timers.push(setTimeout(() => setActivity((a) => a.filter((x) => x.id !== e.id)), TOAST_MS));
    };
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('presence', onPresence);
    s.on('trip.changed', onChanged);
    s.on('trip:evicted', onEvicted);
    if (s.connected) void join();
    return () => {
      s.emit('trip:leave');
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('presence', onPresence);
      s.off('trip.changed', onChanged);
      s.off('trip:evicted', onEvicted);
      timers.forEach(clearTimeout);
      setPresence([]);
    };
  }, [tripId, qc]);

  useEffect(() => {
    viewRef.current = view;
    const s = liveSocket();
    if (s.connected) s.emit('presence:view', { view });
  }, [view]);

  const dismiss = (id: string) => setActivity((a) => a.filter((e) => e.id !== id));
  return { status, presence, activity, me, dismiss };
}
