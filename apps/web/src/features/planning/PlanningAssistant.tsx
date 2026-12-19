import { can, daysBetween, planningToday, type TripWithMembership } from '@rendezvous/shared';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Compass,
  ListChecks,
  MapPinned,
  UserPlus,
  Vote,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useDestinations } from '@/features/destinations/api';
import { TripTimingCard } from '@/features/insights/TripTimingCard';
import { useItinerary } from '@/features/itinerary/api';
import { usePolls } from '@/features/polls/api';
import { cn } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;
type Step = {
  done: boolean;
  title: string;
  body: string;
  to: string;
  cta: string;
  icon: ReactNode;
};
type Nudge = { title: string; to: string; tone: 'accent' | 'warning' };

/** "What next" for the group, derived only from this trip's own data (no invented suggestions). */
export function PlanningAssistant({ ctx }: { ctx: TripWithMembership }) {
  const { trip, membership, counts } = ctx;
  const dests = useDestinations(trip.id).data ?? [];
  const polls = usePolls(trip.id).data ?? [];
  const itin = useItinerary(trip.id).data;

  const today = planningToday();
  const toStart = daysBetween(today, trip.startDate);
  const live = dests.filter((d) => d.status !== 'rejected');
  const confirmed = dests.filter((d) => d.status === 'confirmed');
  const decided = polls.some((p) => p.decision);
  const days = itin?.days ?? [];
  const planned = days.filter((d) => d.items.length > 0).length;
  const organiser = can(membership.role, 'poll.manage');

  const steps: Step[] = [
    {
      done: counts.members > 1,
      title: 'Bring the group in',
      body: 'Share an invite link so everyone can suggest and vote.',
      to: '../members',
      cta: 'Invite',
      icon: <UserPlus className="size-4" />,
    },
    {
      done: live.length >= 2,
      title: 'Gather ideas',
      body: 'Suggest at least two places so there is something to choose between.',
      to: '../discover',
      cta: 'Discover',
      icon: <Compass className="size-4" />,
    },
    {
      done: polls.length > 0,
      title: 'Put it to a vote',
      body: 'Turn the shortlist into a poll — one vote each.',
      to: '../decisions',
      cta: 'New poll',
      icon: <Vote className="size-4" />,
    },
    {
      done: decided || confirmed.length > 0,
      title: 'Make the call',
      body: 'An organiser closes the poll and confirms the winner.',
      to: '../decisions',
      cta: 'Decide',
      icon: <CheckCircle2 className="size-4" />,
    },
    {
      done: days.length > 0 && planned === days.length,
      title: 'Plan every day',
      body: `${planned} of ${days.length} days have stops.`,
      to: '../itinerary',
      cta: 'Itinerary',
      icon: <ListChecks className="size-4" />,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);

  const nudges: Nudge[] = [
    ...polls
      .filter((p) => p.status === 'open' && !p.myVoteOptionId)
      .map((p) => ({
        title: `You haven’t voted on “${p.title}”`,
        to: '../decisions',
        tone: 'accent' as const,
      })),
    ...(organiser
      ? polls
          .filter((p) => p.status === 'closed' && !p.decision)
          .map((p) => ({
            title: `“${p.title}” closed — record the decision`,
            to: '../decisions',
            tone: 'warning' as const,
          }))
      : []),
    ...days
      .filter((d) => {
        const timed = d.items.filter((i) => i.startTime).map((i) => i.startTime!);
        return timed.some((t, i) => i > 0 && t < timed[i - 1]!);
      })
      .map((d) => ({
        title: `Day ${d.dayNumber}: stops aren’t in time order`,
        to: '../itinerary',
        tone: 'warning' as const,
      })),
    ...(toStart >= 0 && toStart <= 14 && planned < days.length
      ? [
          {
            title: `${days.length - planned} day(s) still unplanned and the trip is ${toStart === 0 ? 'today' : `in ${toStart} days`}`,
            to: '../itinerary',
            tone: 'warning' as const,
          },
        ]
      : []),
  ];
  const focus = confirmed[0] ?? live.find((d) => d.status === 'shortlisted') ?? live[0];

  return (
    <section aria-labelledby="assistant-h" className="flex flex-col gap-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease }}
        className="relative overflow-hidden rounded-xl border border-border bg-surface p-5"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-primary-soft opacity-70 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <Ring value={doneCount / steps.length} label={`${doneCount}/${steps.length}`} />
          <div className="min-w-0 flex-1">
            <h2 id="assistant-h" className="font-serif text-[22px] font-semibold">
              {next ? `Next: ${next.title.toLowerCase()}` : 'Plan complete — enjoy the trip'}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-text-muted">
              <CalendarClock className="size-4" aria-hidden />
              {toStart > 0
                ? `Starts in ${toStart} ${toStart === 1 ? 'day' : 'days'}`
                : toStart === 0
                  ? 'Starts today'
                  : 'Under way'}
            </p>
          </div>
          {next && (
            <motion.div whileHover={{ x: 3 }}>
              <Link
                to={next.to}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-[15px] font-medium text-primary-fg hover:bg-primary-hover"
              >
                {next.cta} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </motion.div>
          )}
        </div>

        <ol className="relative mt-5 grid gap-2 sm:grid-cols-5">
          {steps.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.07, duration: 0.4, ease }}
            >
              <Link
                to={s.to}
                className={cn(
                  'flex h-full flex-col gap-1 rounded-lg border p-3 transition-[border-color,transform] hover:-translate-y-0.5',
                  s.done
                    ? 'border-primary/40 bg-primary-soft'
                    : s === next
                      ? 'border-accent bg-accent-soft'
                      : 'border-border',
                )}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  {s.done ? (
                    <CheckCircle2 className="size-4 text-primary" aria-label="Done" />
                  ) : (
                    <Circle className="size-4 text-text-faint" aria-label="To do" />
                  )}
                  {s.title}
                </span>
                <span className="text-[12px] text-text-muted">{s.body}</span>
              </Link>
            </motion.li>
          ))}
        </ol>
      </motion.div>

      {nudges.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Needs attention">
          {nudges.map((n, i) => (
            <motion.li
              key={n.title}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.06 }}
            >
              <Link
                to={n.to}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-4 py-2.5 text-[14px] transition-colors hover:bg-bg-subtle',
                  n.tone === 'warning' ? 'border-warning' : 'border-accent',
                )}
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    n.tone === 'warning' ? 'bg-warning' : 'bg-accent',
                  )}
                  aria-hidden
                />
                {n.title}
                <ArrowRight className="ml-auto size-4 text-text-muted" aria-hidden />
              </Link>
            </motion.li>
          ))}
        </ul>
      )}

      {focus && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium tracking-[0.04em] text-text-muted uppercase">
            <MapPinned className="size-3.5" aria-hidden /> Timing for {focus.title} ({focus.status})
          </p>
          <TripTimingCard
            name={focus.place.name}
            lat={focus.place.latitude}
            lng={focus.place.longitude}
            startDate={trip.startDate}
            endDate={trip.endDate}
          />
        </div>
      )}
    </section>
  );
}

function Ring({ value, label }: { value: number; label: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative grid size-16 place-items-center"
      role="img"
      aria-label={`Planning progress ${label}`}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-bg-subtle" />
        <motion.circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-primary"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - value) }}
          transition={{ duration: 1.1, ease }}
        />
      </svg>
      <span className="font-serif text-[15px] font-semibold tabular-nums">{label}</span>
    </div>
  );
}
