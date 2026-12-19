import {
  can,
  MAX_POLL_OPTIONS,
  MIN_DEADLINE_MS,
  pollType,
  type Poll,
  type PollType,
  type TripWithMembership,
} from '@rendezvous/shared';
import {
  BadgeCheck,
  Check,
  Clock,
  Crown,
  EyeOff,
  Lock,
  Plus,
  Trash2,
  UserX,
  Vote,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ErrorState, Loading } from '@/components/ui/states';
import { useDestinations } from '@/features/destinations/api';
import {
  useCancelPoll,
  useClosePoll,
  useCreatePoll,
  useDecide,
  usePolls,
  useVote,
} from '@/features/polls/api';
import { useMembers } from '@/features/trips/api';
import { cn } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;
const input = 'h-10 w-full rounded-sm border border-border-strong bg-surface px-3 text-[14px]';
const rel = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
function closesIn(deadline: string) {
  const m = Math.round((Date.parse(deadline) - Date.now()) / 60_000);
  return m < 60
    ? rel.format(m, 'minute')
    : m < 48 * 60
      ? rel.format(Math.round(m / 60), 'hour')
      : rel.format(Math.round(m / 1440), 'day');
}
/** `datetime-local` value (local time, minutes precision). */
const localInput = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function DecisionsPage() {
  const { tripId = '' } = useParams();
  const ctx = useOutletContext<TripWithMembership>();
  const polls = usePolls(tripId);
  const [creating, setCreating] = useState(false);

  if (polls.isPending) return <Loading rows={3} />;
  if (polls.error) return <ErrorState error={polls.error} retry={polls.refetch} />;
  const open = polls.data.filter((p) => p.status === 'open');
  const done = polls.data.filter((p) => p.status !== 'open');

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-[24px] font-semibold">Decide together</h2>
          <p className="text-text-muted">Vote on options; an organiser records the final call.</p>
        </div>
        {!creating && ctx.trip.status !== 'archived' && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> New poll
          </Button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {creating && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease }}
            className="overflow-hidden"
          >
            <NewPoll tripId={tripId} tripEnd={ctx.trip.endDate} onDone={() => setCreating(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {polls.data.length === 0 && !creating && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-lg border border-dashed border-border-strong px-6 py-12 text-center"
        >
          <motion.span
            animate={{ rotate: [0, -8, 8, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 }}
            className="mx-auto grid size-12 place-items-center rounded-full bg-primary text-primary-fg"
          >
            <Vote className="size-5" aria-hidden />
          </motion.span>
          <p className="mt-3 font-serif text-[18px] font-semibold">No polls yet</p>
          <p className="mt-1 text-text-muted">
            Shortlist a few places in Discover, then put them to a vote.
          </p>
        </motion.div>
      )}

      {open.length > 0 && <Section title="Open" polls={open} tripId={tripId} ctx={ctx} />}
      {done.length > 0 && (
        <Section title="Closed & decided" polls={done} tripId={tripId} ctx={ctx} />
      )}
    </div>
  );
}

function Section({
  title,
  polls,
  tripId,
  ctx,
}: {
  title: string;
  polls: Poll[];
  tripId: string;
  ctx: TripWithMembership;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="text-[12px] font-medium tracking-[0.04em] text-text-muted uppercase">
        {title}
      </h3>
      <AnimatePresence initial={true}>
        {polls.map((p, i) => (
          <PollCard key={p.id} poll={p} index={i} tripId={tripId} ctx={ctx} />
        ))}
      </AnimatePresence>
    </section>
  );
}

function PollCard({
  poll,
  index,
  tripId,
  ctx,
}: {
  poll: Poll;
  index: number;
  tripId: string;
  ctx: TripWithMembership;
}) {
  const vote = useVote(tripId);
  const close = useClosePoll(tripId);
  const cancel = useCancelPoll(tripId);
  const members = useMembers(tripId);
  const names = new Map((members.data ?? []).map((m) => [m.id, m.displayName]));
  const me = ctx.membership;
  const isOpen = poll.status === 'open';
  const manage = can(me.role, 'poll.manage') || poll.createdByMemberId === me.id;
  const hidden = poll.totalVotes === null;
  const total = poll.totalVotes ?? 0;
  const chosen = poll.decision?.chosenOptionId;
  const err = vote.error ?? close.error ?? cancel.error;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.4, delay: Math.min(index, 6) * 0.06, ease }}
      className={cn(
        'relative overflow-hidden rounded-xl border bg-surface p-5 shadow-sm',
        poll.decision ? 'border-primary' : 'border-border',
        poll.status === 'cancelled' && 'opacity-60',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.06em] text-text-muted uppercase">
            {poll.type}
          </p>
          <h4 className="font-serif text-[20px] leading-tight font-semibold">{poll.title}</h4>
          {poll.description && (
            <p className="mt-1 text-[14px] text-text-muted">{poll.description}</p>
          )}
        </div>
        <StatusPill poll={poll} />
      </header>

      {hidden && isOpen && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-sm bg-bg-subtle px-2 py-1 text-[12px] text-text-muted">
          <EyeOff className="size-3.5" aria-hidden /> Results are revealed when the poll closes
        </p>
      )}

      <ul
        className="mt-4 flex flex-col gap-2"
        role={isOpen ? 'radiogroup' : undefined}
        aria-label={`Options for ${poll.title}`}
      >
        {poll.options.map((o, i) => {
          const mine = poll.myVoteOptionId === o.id;
          const share = total ? (o.votes ?? 0) / total : 0;
          const leader = poll.leaders.includes(o.id);
          const won = chosen === o.id;
          return (
            <li key={o.id}>
              <button
                type="button"
                role={isOpen ? 'radio' : undefined}
                aria-checked={isOpen ? mine : undefined}
                disabled={!isOpen || vote.isPending}
                onClick={() => vote.mutate({ pollId: poll.id, optionId: o.id })}
                className={cn(
                  'group relative flex w-full items-center gap-3 overflow-hidden rounded-lg border px-4 py-3 text-left transition-colors',
                  won ? 'border-primary' : mine ? 'border-accent' : 'border-border',
                  isOpen && 'hover:border-border-strong active:scale-[0.99]',
                )}
              >
                {!hidden && (
                  <motion.span
                    aria-hidden
                    className={cn(
                      'absolute inset-y-0 left-0 origin-left',
                      won ? 'bg-primary-soft' : mine ? 'bg-accent-soft' : 'bg-bg-subtle',
                    )}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(share * 100, 0)}%` }}
                    transition={{ duration: 0.8, delay: 0.1 + i * 0.05, ease }}
                  />
                )}
                <span
                  className={cn(
                    'relative grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
                    mine ? 'border-accent bg-accent text-white' : 'border-border-strong',
                  )}
                >
                  <AnimatePresence>
                    {mine && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                      >
                        <Check className="size-3" strokeWidth={3} aria-hidden />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    {o.label}
                    {leader && !poll.decision && poll.status !== 'open' && (
                      <Crown className="size-4 text-accent" aria-label="Most votes" />
                    )}
                    {won && <BadgeCheck className="size-4 text-primary" aria-label="Chosen" />}
                  </span>
                  {o.voterMemberIds && o.voterMemberIds.length > 0 && (
                    <span className="block truncate text-[12px] text-text-muted">
                      {o.voterMemberIds
                        .map((id) => (id === me.id ? 'You' : (names.get(id) ?? 'Former member')))
                        .join(', ')}
                    </span>
                  )}
                </span>
                {!hidden && (
                  <span className="relative text-[13px] font-semibold tabular-nums">
                    {o.votes}{' '}
                    <span className="font-normal text-text-muted">
                      · {Math.round(share * 100)}%
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-text-muted">
        <span className="tabular-nums">
          {hidden ? 'Votes hidden' : `${total} ${total === 1 ? 'vote' : 'votes'}`}
        </span>
        {poll.anonymous && (
          <span className="inline-flex items-center gap-1">
            <UserX className="size-3.5" aria-hidden /> anonymous
          </span>
        )}
        <span className="ml-auto flex gap-2">
          {isOpen && manage && (
            <Button
              variant="secondary"
              onClick={() => close.mutate(poll.id)}
              loading={close.isPending}
            >
              <Lock className="size-4" aria-hidden /> Close now
            </Button>
          )}
          {manage && !poll.decision && poll.status !== 'cancelled' && (
            <Button
              variant="ghost"
              onClick={() => cancel.mutate(poll.id)}
              aria-label={`Cancel poll ${poll.title}`}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </span>
      </footer>
      {err && <p className="mt-2 text-[13px] text-danger">{err.message}</p>}

      {poll.status === 'closed' && !poll.decision && can(me.role, 'poll.manage') && (
        <DecidePanel poll={poll} tripId={tripId} />
      )}
      {poll.status === 'closed' && !poll.decision && !can(me.role, 'poll.manage') && (
        <p className="mt-3 text-[13px] text-text-muted">
          Waiting for an organiser to record the decision.
        </p>
      )}
      <AnimatePresence>
        {poll.decision && (
          <DecisionBanner poll={poll} name={names.get(poll.decision.decidedByMemberId)} />
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function StatusPill({ poll }: { poll: Poll }) {
  const [label, tone] = poll.decision
    ? ['Decided', 'bg-primary text-primary-fg']
    : poll.status === 'open'
      ? [poll.deadline ? `Closes ${closesIn(poll.deadline)}` : 'Open', 'bg-accent-soft text-text']
      : poll.status === 'closed'
        ? ['Closed', 'bg-bg-subtle text-text']
        : ['Cancelled', 'bg-bg-subtle text-text-muted'];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium',
        tone,
      )}
    >
      {poll.status === 'open' && (
        <motion.span
          className="size-1.5 rounded-full bg-accent"
          animate={{ opacity: [1, 0.3, 1] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
      )}
      {poll.status === 'open' && poll.deadline && <Clock className="size-3" aria-hidden />}
      {label}
    </span>
  );
}

function DecidePanel({ poll, tripId }: { poll: Poll; tripId: string }) {
  const decide = useDecide(tripId);
  const tie = poll.leaders.length > 1;
  const [choice, setChoice] = useState(tie ? '' : (poll.leaders[0] ?? ''));
  const [why, setWhy] = useState('');
  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (choice)
          decide.mutate({
            pollId: poll.id,
            chosenOptionId: choice,
            ...(why.trim() ? { rationale: why.trim() } : {}),
          });
      }}
      className="mt-4 flex flex-col gap-2 rounded-lg border border-border bg-bg-subtle p-3"
      aria-label="Record decision"
    >
      <p className="text-[13px] font-semibold">
        {tie ? 'It’s a tie — make the call' : 'Record the decision'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          className={input}
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          required
          aria-label="Chosen option"
        >
          <option value="" disabled>
            Choose the winning option
          </option>
          {poll.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label} {poll.leaders.includes(o.id) ? '(most votes)' : ''}
            </option>
          ))}
        </select>
        <input
          className={input}
          placeholder="Why? (optional)"
          value={why}
          maxLength={2000}
          onChange={(e) => setWhy(e.target.value)}
        />
        <Button type="submit" loading={decide.isPending} disabled={!choice}>
          Confirm
        </Button>
      </div>
      {poll.options.some((o) => o.destinationId) && (
        <p className="text-[12px] text-text-muted">
          A linked place becomes “confirmed” in Discover.
        </p>
      )}
      {decide.error && <p className="text-[13px] text-danger">{decide.error.message}</p>}
    </motion.form>
  );
}

function DecisionBanner({ poll, name }: { poll: Poll; name?: string }) {
  const opt = poll.options.find((o) => o.id === poll.decision!.chosenOptionId);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
      className="mt-4 flex items-start gap-3 rounded-lg bg-primary px-4 py-3 text-primary-fg"
    >
      <BadgeCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-semibold">Decided: {opt?.label}</p>
        <p className="text-[13px] opacity-90">
          by {name ?? 'an organiser'} · {new Date(poll.decision!.decidedAt).toLocaleDateString()} ·
          confirmed
        </p>
        {poll.decision!.rationale && (
          <p className="mt-1 text-[13px]">“{poll.decision!.rationale}”</p>
        )}
      </div>
    </motion.div>
  );
}

function NewPoll({
  tripId,
  tripEnd,
  onDone,
}: {
  tripId: string;
  tripEnd: string;
  onDone: () => void;
}) {
  const create = useCreatePoll(tripId);
  const dests = (useDestinations(tripId).data ?? []).filter((d) => d.status !== 'rejected');
  const [type, setType] = useState<PollType>('destination');
  const [title, setTitle] = useState('');
  const [options, setOptions] = useState<{ label: string; destinationId?: string }[]>([
    { label: '' },
    { label: '' },
  ]);
  const [deadline, setDeadline] = useState('');
  const [afterClose, setAfterClose] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [touched, setTouched] = useState(false);

  const filled = options.filter((o) => o.label.trim());
  const lower = filled.map((o) => o.label.trim().toLocaleLowerCase());
  const dupes = lower.filter((l, i) => lower.indexOf(l) !== i);
  const [openedAt] = useState(() => Date.now()); // form-open time; the server re-checks on submit
  const minDeadline = localInput(new Date(openedAt + MIN_DEADLINE_MS + 60_000));
  const maxDeadline = `${tripEnd}T23:59`;
  const deadlineErr =
    deadline &&
    (deadline < minDeadline
      ? 'Pick a time at least 5 minutes from now'
      : deadline > maxDeadline
        ? 'Must close before the trip ends'
        : null);
  const errors = [
    !title.trim() && 'Give the poll a question',
    filled.length < 2 && 'Add at least two options',
    dupes.length > 0 && `Duplicate option: ${dupes[0]}`,
    deadlineErr,
  ].filter(Boolean) as string[];

  const addDest = (id: string) => {
    const d = dests.find((x) => x.id === id);
    if (!d || options.some((o) => o.destinationId === id)) return;
    const blank = options.findIndex((o) => !o.label.trim());
    const next = { label: d.title, destinationId: d.id };
    setOptions(
      blank >= 0
        ? options.map((o, i) => (i === blank ? next : o))
        : [...options, next].slice(0, MAX_POLL_OPTIONS),
    );
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (errors.length) return;
    create.mutate(
      {
        type,
        title: title.trim(),
        options: filled.map((o) => ({
          label: o.label.trim(),
          ...(o.destinationId ? { destinationId: o.destinationId } : {}),
        })),
        ...(deadline ? { deadline: new Date(deadline).toISOString() } : {}),
        resultsVisibility: afterClose ? 'after_close' : 'live',
        anonymous,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm"
      aria-label="New poll"
      noValidate
    >
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Type
          <select
            className={cn(input, 'capitalize')}
            value={type}
            onChange={(e) => setType(e.target.value as PollType)}
          >
            {pollType.options.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Question
          <input
            className={input}
            value={title}
            maxLength={120}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Where should we spend New Year’s Eve?"
          />
        </label>
      </div>

      {dests.length > 0 && (
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Add from Discover</p>
          <div className="flex flex-wrap gap-1.5">
            {dests.map((d) => {
              const used = options.some((o) => o.destinationId === d.id);
              return (
                <motion.button
                  key={d.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={used}
                  onClick={() => addDest(d.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[13px] transition-colors',
                    used
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border-strong hover:border-primary',
                  )}
                >
                  {used ? '✓ ' : '+ '}
                  {d.title}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-medium">Options</p>
        <AnimatePresence initial={false}>
          {options.map((o, i) => (
            <motion.div
              key={i}
              layout
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="flex gap-2"
            >
              <input
                className={cn(
                  input,
                  dupes.includes(o.label.trim().toLocaleLowerCase()) && 'border-danger',
                )}
                value={o.label}
                maxLength={120}
                aria-label={`Option ${i + 1}`}
                placeholder={`Option ${i + 1}`}
                onChange={(e) =>
                  setOptions(options.map((x, j) => (j === i ? { label: e.target.value } : x)))
                }
              />
              <Button
                type="button"
                variant="ghost"
                className="px-2"
                disabled={options.length <= 2}
                onClick={() => setOptions(options.filter((_, j) => j !== i))}
                aria-label={`Remove option ${i + 1}`}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </motion.div>
          ))}
        </AnimatePresence>
        {options.length < MAX_POLL_OPTIONS && (
          <Button
            type="button"
            variant="link"
            className="self-start"
            onClick={() => setOptions([...options, { label: '' }])}
          >
            <Plus className="size-4" aria-hidden /> Add option
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Closes (optional)
          <input
            type="datetime-local"
            className={cn(input, deadlineErr && 'border-danger')}
            min={minDeadline}
            max={maxDeadline}
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-[13px] sm:mt-6">
          <input
            type="checkbox"
            checked={afterClose}
            onChange={(e) => setAfterClose(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Hide results until close
        </label>
        <label className="flex items-center gap-2 text-[13px] sm:mt-6">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Anonymous votes
        </label>
      </div>

      {touched && errors.length > 0 && (
        <ul role="alert" className="text-[13px] text-danger">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {create.error && <p className="text-[13px] text-danger">{create.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={create.isPending}>
          Start poll
        </Button>
      </div>
    </form>
  );
}
