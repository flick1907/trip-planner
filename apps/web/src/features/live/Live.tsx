import type { LiveArea, Member, PresenceEntry, TripChangedEvent } from '@rendezvous/shared';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { PEOPLE } from '@/lib/trip-look';
import { cn } from '@/lib/utils';
import { TOAST_MS, type LiveStatus } from './useTripLive';

const TAB: Record<string, string> = {
  overview: 'Overview',
  discover: 'Discover',
  decisions: 'Decisions',
  itinerary: 'Itinerary',
  map: 'Map',
  money: 'Money',
  final: 'Final plan',
  members: 'Members',
};

const WHAT: Record<LiveArea, { did: string; to: string }> = {
  trip: { did: 'updated the trip details', to: 'overview' },
  members: { did: 'changed who’s in the group', to: 'members' },
  destinations: { did: 'updated the place ideas', to: 'discover' },
  itinerary: { did: 'edited the itinerary', to: 'itinerary' },
  polls: { did: 'updated a poll', to: 'decisions' },
  money: { did: 'updated the expenses', to: 'money' },
  budget: { did: 'updated their budget', to: 'money' },
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

export function usePeople(members: Member[]) {
  return (id: string | null) => {
    const i = members.findIndex((m) => m.id === id);
    return {
      name: members[i]?.displayName ?? 'Someone',
      color: i < 0 ? '#5b6560' : PEOPLE[i % PEOPLE.length]!,
    };
  };
}

function Avatar({ name, color, size = 28 }: { name: string; color: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ background: color, width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials(name)}
    </span>
  );
}

/** Header strip: connection state + who else has this trip open, and on which tab. */
export function LivePresence({
  status,
  presence,
  me,
  members,
}: {
  status: LiveStatus;
  presence: PresenceEntry[];
  me: string | null;
  members: Member[];
}) {
  const person = usePeople(members);
  const reduce = useReducedMotion();
  const others = presence.filter((p) => p.memberId !== me);
  const live = status === 'live';
  const summary = others.length
    ? `${others.length} other${others.length > 1 ? 's' : ''} planning now: ` +
      others
        .map((p) => `${person(p.memberId).name}${p.view ? ` on ${TAB[p.view] ?? p.view}` : ''}`)
        .join(', ')
    : live
      ? 'Live. Changes from the group appear here instantly.'
      : 'Reconnecting…';

  return (
    <div className="flex items-center gap-2" role="status" aria-label={summary}>
      <span
        className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-[12px] font-medium backdrop-blur"
        title={summary}
      >
        <span className="relative grid size-2 place-items-center">
          {live && !reduce && (
            <motion.span
              className="absolute inset-0 rounded-full bg-emerald-300"
              animate={{ scale: [1, 2.6], opacity: [0.7, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
            />
          )}
          <span className={cn('size-2 rounded-full', live ? 'bg-emerald-300' : 'bg-amber-300')} />
        </span>
        {live ? 'Live' : 'Reconnecting'}
      </span>
      <ul className="flex items-center" aria-hidden>
        <AnimatePresence initial={false}>
          {others.slice(0, 5).map((p, i) => {
            const who = person(p.memberId);
            return (
              <motion.li
                key={p.memberId}
                layout
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className={cn('group relative rounded-full ring-2 ring-white/70', i > 0 && '-ml-2')}
                style={{ zIndex: 10 - i }}
              >
                <Avatar name={who.name} color={who.color} />
                <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-300 ring-2 ring-white/80" />
                <span className="pointer-events-none absolute top-full left-1/2 z-20 mt-2 -translate-x-1/2 rounded-lg bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-white opacity-0 shadow-lift transition-opacity group-hover:opacity-100">
                  {who.name}
                  {p.view && <span className="text-white/60"> · {TAB[p.view] ?? p.view}</span>}
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {others.length > 5 && (
          <li className="-ml-2 grid size-7 place-items-center rounded-full bg-white/25 text-[11px] font-semibold ring-2 ring-white/70">
            +{others.length - 5}
          </li>
        )}
      </ul>
      {others.length > 0 && (
        <span className="hidden text-[12px] text-white/75 sm:inline">
          {others.length === 1
            ? `${person(others[0]!.memberId).name.split(' ')[0]} is here`
            : `${others.length} here now`}
        </span>
      )}
    </div>
  );
}

function Toast({
  e,
  members,
  current,
  onClose,
}: {
  e: TripChangedEvent;
  members: Member[];
  current: string;
  onClose: () => void;
}) {
  const who = usePeople(members)(e.actorMemberId);
  const what = WHAT[e.area];
  const anon = e.actorMemberId === null;
  return (
    <motion.li
      layout
      initial={{ x: -40, opacity: 0, scale: 0.96 }}
      animate={{ x: 0, opacity: 1, scale: 1 }}
      exit={{ x: -40, opacity: 0, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className="pointer-events-auto relative flex w-[min(340px,calc(100vw-2.5rem))] items-center gap-3 overflow-hidden rounded-2xl border border-border bg-surface/95 py-3 pr-2 pl-3 shadow-lift backdrop-blur"
    >
      <motion.span
        aria-hidden
        className="absolute bottom-0 left-0 h-0.5"
        style={{ background: who.color }}
        initial={{ width: '100%' }}
        animate={{ width: '0%' }}
        transition={{ duration: TOAST_MS / 1000, ease: 'linear' }}
      />
      {anon ? (
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-[15px]"
        >
          ✓
        </span>
      ) : (
        <Avatar name={who.name} color={who.color} size={36} />
      )}
      <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
        {anon ? (
          'Someone voted in a poll'
        ) : (
          <>
            <span className="font-semibold">{who.name}</span> {what.did}
          </>
        )}
        <span className="block text-[12px] text-text-muted">
          Just now
          {current !== what.to && (
            <>
              {' · '}
              <Link
                to={what.to}
                onClick={onClose}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                See it
              </Link>
            </>
          )}
          {current === what.to && ' · updated on this page'}
        </span>
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss"
        className="grid size-8 shrink-0 place-items-center rounded-full text-text-muted hover:bg-bg-subtle hover:text-text"
      >
        <X className="size-4" />
      </button>
    </motion.li>
  );
}

/** Bottom-left feed of what other members just changed (the AI dock owns bottom-right). */
export function LiveFeed({
  activity,
  members,
  current,
  dismiss,
}: {
  activity: TripChangedEvent[];
  members: Member[];
  current: string;
  dismiss: (id: string) => void;
}) {
  return (
    <ol
      aria-live="polite"
      aria-label="Live updates from your group"
      className="pointer-events-none fixed bottom-20 left-5 z-40 sm:bottom-5 flex flex-col-reverse gap-2 print:hidden"
    >
      <AnimatePresence initial={false}>
        {activity.map((e) => (
          <Toast
            key={e.id}
            e={e}
            members={members}
            current={current}
            onClose={() => dismiss(e.id)}
          />
        ))}
      </AnimatePresence>
    </ol>
  );
}
