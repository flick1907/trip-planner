import {
  planningToday,
  type AssistantMessage,
  type AssistantSuggestion,
  type ItineraryDay,
} from '@rendezvous/shared';
import {
  ArrowUp,
  Check,
  CloudRain,
  Clock,
  Compass,
  Plus,
  Sparkles,
  Sunset,
  Wand2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TypingDots, WordReveal, ease, spring } from '@/components/motion';
import { useAddItem } from '@/features/itinerary/api';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAssistant, useSendMessage } from './api';

const dayColor = (n: number) => `var(--day-${((n - 1) % 3) + 1})`;
const MAX = 500;

/** Animated gradient orb — the assistant's identity mark. */
function Orb({ size = 32, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{
          background: 'conic-gradient(from 0deg, #c98b5e, #5f7d6b, #4b6a88, #f3d7c2, #c98b5e)',
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: busy ? 2 : 9, repeat: Infinity, ease: 'linear' }}
      />
      <span className="absolute inset-[3px] rounded-full bg-ink" />
      <Sparkles className="relative size-[45%] text-[#f3d7c2]" />
    </span>
  );
}

function CreditsMeter({
  remaining,
  limit,
  resetsAt,
}: {
  remaining: number;
  limit: number;
  resetsAt: string | null;
}) {
  const r = 9;
  const c = 2 * Math.PI * r;
  const left = remaining / limit;
  const reset = resetsAt
    ? new Date(resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-[12px] font-medium"
      title={reset && remaining < limit ? `A credit returns at ${reset}` : undefined}
    >
      <svg viewBox="0 0 24 24" className="size-6 -rotate-90" aria-hidden>
        <circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="opacity-20"
        />
        <motion.circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke={left > 0.34 ? '#f3d7c2' : '#e8a08a'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          animate={{ strokeDashoffset: c * (1 - left) }}
          transition={spring.soft}
        />
      </svg>
      <span className="tabular-nums">
        {remaining}/{limit} <span className="font-normal opacity-70">messages left</span>
      </span>
    </span>
  );
}

/**
 * AI Planner (D-028): private Gemini chat grounded in this trip. Suggestions become itinerary stops in one tap.
 * Credits are enforced by the API; this only reflects them.
 */
export function AssistantPanel({
  tripId,
  days,
  destinations,
  className,
}: {
  tripId: string;
  days: ItineraryDay[];
  destinations: string[];
  className?: string;
}) {
  const thread = useAssistant(tripId);
  const send = useSendMessage(tripId);
  const [text, setText] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [freshId, setFreshId] = useState<string | null>(null);

  const credits = thread.data?.credits;
  const out = !!credits && credits.remaining === 0;
  const available = thread.data?.available ?? true;
  const messages = thread.data?.messages ?? [];

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, send.isPending]);

  const submit = (msg: string) => {
    const m = msg.trim();
    if (!m || send.isPending || out) return;
    setText('');
    send.mutate(m, { onSuccess: (d) => setFreshId(d.messages[1]?.id ?? null) });
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(text);
  };

  const firstFree = days.find((d) => d.items.length === 0 && d.date >= planningToday());
  const starters = [
    {
      icon: Wand2,
      text: destinations[0]
        ? `Plan a relaxed Day 1 around ${destinations[0]}`
        : 'Plan a relaxed first day for us',
    },
    {
      icon: Compass,
      text: firstFree
        ? `Fill Day ${firstFree.dayNumber} with a good mix of sights and food`
        : 'What are we missing on this trip?',
    },
    { icon: Sunset, text: 'Where should we catch the best sunset?' },
    { icon: CloudRain, text: 'Give us a rainy-day backup plan' },
  ];

  const err = send.error;
  const errText =
    err instanceof ApiError
      ? err.code === 'RATE_LIMITED'
        ? err.message
        : err.status === 503
          ? 'The AI planner is unavailable right now — your credit was not used.'
          : err.message
      : null;

  return (
    <section
      aria-label="AI Planner"
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card',
        className,
      )}
    >
      <header className="rv-grain relative flex items-center gap-3 overflow-hidden bg-ink px-4 py-3 text-white">
        <motion.div
          aria-hidden
          className="absolute -top-16 -right-10 size-40 rounded-full bg-[#c98b5e] opacity-30 blur-3xl"
          animate={{ x: [0, -20, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        />
        <Orb busy={send.isPending} />
        <div className="relative min-w-0 flex-1">
          <h2 className="font-serif text-[17px] leading-tight font-semibold">AI Planner</h2>
          <p className="truncate text-[12px] text-white/65">
            Gemini · knows your dates, places and plan
          </p>
        </div>
        {credits && <CreditsMeter {...credits} />}
      </header>

      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-y-auto px-4 py-4"
        aria-live="polite"
      >
        {!available ? (
          <p className="rounded-xl bg-bg-subtle p-4 text-[14px] text-text-muted">
            The AI planner isn’t configured on this server.
          </p>
        ) : messages.length === 0 && !send.isPending ? (
          <div>
            <p className="font-serif text-[20px] leading-snug">
              <WordReveal text="Ask me to shape your days — I’ll suggest stops you can add in one tap." />
            </p>
            <motion.ul
              className="mt-4 grid gap-2 sm:grid-cols-2"
              initial="hidden"
              animate="show"
              variants={{
                hidden: {},
                show: { transition: { staggerChildren: 0.06, delayChildren: 0.3 } },
              }}
            >
              {starters.map(({ icon: Icon, text: t }) => (
                <motion.li
                  key={t}
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: ease.out } },
                  }}
                >
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={out}
                    onClick={() => submit(t)}
                    className="flex h-full w-full items-start gap-2 rounded-xl border border-border bg-bg p-3 text-left text-[13.5px] leading-snug transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-50"
                  >
                    <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                    {t}
                  </motion.button>
                </motion.li>
              ))}
            </motion.ul>
          </div>
        ) : (
          <ol className="flex flex-col gap-4">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <Message key={m.id} m={m} fresh={m.id === freshId} tripId={tripId} days={days} />
              ))}
              {send.isPending && (
                <motion.li
                  key="typing"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2"
                >
                  <Orb size={26} busy />
                  <span className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-bg-subtle px-3.5 py-2.5 text-[13px] text-text-muted">
                    <TypingDots /> Reading your trip…
                  </span>
                </motion.li>
              )}
            </AnimatePresence>
          </ol>
        )}
      </div>

      <AnimatePresence>
        {errText && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            role="alert"
            className="mx-4 mb-2 rounded-lg bg-accent-soft px-3 py-2 text-[13px]"
          >
            {errText}
          </motion.p>
        )}
      </AnimatePresence>

      <form onSubmit={onSubmit} className="border-t border-border p-3">
        {out ? (
          <p className="rounded-xl bg-bg-subtle px-3 py-3 text-center text-[13px] text-text-muted">
            You’ve used your {credits!.limit} AI messages.{' '}
            {credits!.resetsAt && (
              <>
                Next one at{' '}
                {new Date(credits!.resetsAt).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                .
              </>
            )}
          </p>
        ) : (
          <div className="flex items-end gap-2 rounded-xl border border-border-strong bg-bg px-3 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <label htmlFor={`ai-${tripId}`} className="sr-only">
              Ask the AI planner
            </label>
            <textarea
              id={`ai-${tripId}`}
              ref={area}
              rows={1}
              value={text}
              maxLength={MAX}
              disabled={!available}
              placeholder="e.g. Plan day 2 with a fort, lunch and a beach sunset"
              onChange={(e) => {
                setText(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submit(text);
                }
              }}
              className="max-h-[140px] min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[14px] outline-none placeholder:text-text-faint"
            />
            <span
              className={cn(
                'pb-1.5 text-[11px] tabular-nums',
                text.length > MAX - 50 ? 'text-warning' : 'text-text-faint',
              )}
            >
              {text.length > 0 && `${text.length}/${MAX}`}
            </span>
            <motion.button
              type="submit"
              aria-label="Send"
              disabled={!text.trim() || send.isPending || !available}
              whileTap={{ scale: 0.9 }}
              animate={{ scale: text.trim() ? 1 : 0.9, opacity: text.trim() ? 1 : 0.5 }}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white"
            >
              <ArrowUp className="size-4" aria-hidden />
            </motion.button>
          </div>
        )}
        <p className="mt-1.5 text-center text-[11px] text-text-faint">
          AI suggestions are ideas, not bookings. Check times and prices before you go.
        </p>
      </form>
    </section>
  );
}

function Message({
  m,
  fresh,
  tripId,
  days,
}: {
  m: AssistantMessage;
  fresh: boolean;
  tripId: string;
  days: ItineraryDay[];
}) {
  const mine = m.role === 'user';
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: ease.out }}
      className={cn('flex gap-2', mine && 'justify-end')}
    >
      {!mine && <Orb size={26} />}
      <div className={cn('flex max-w-[88%] min-w-0 flex-col gap-2', mine && 'items-end')}>
        <p
          className={cn(
            'rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line',
            mine ? 'rounded-tr-sm bg-ink text-white' : 'rounded-tl-sm bg-bg-subtle text-text',
            m.id.startsWith('pending-') && 'opacity-70',
          )}
        >
          {fresh && !mine ? <WordReveal text={m.content} step={0.012} /> : m.content}
        </p>
        {m.suggestions.length > 0 && (
          <ul className="flex w-full flex-col gap-2">
            {m.suggestions.map((s, i) => (
              <Suggestion
                key={`${m.id}-${i}`}
                s={s}
                i={i}
                fresh={fresh}
                tripId={tripId}
                days={days}
              />
            ))}
          </ul>
        )}
      </div>
    </motion.li>
  );
}

function Suggestion({
  s,
  i,
  fresh,
  tripId,
  days,
}: {
  s: AssistantSuggestion;
  i: number;
  fresh: boolean;
  tripId: string;
  days: ItineraryDay[];
}) {
  const add = useAddItem(tripId);
  const today = planningToday();
  const open = days.filter((d) => d.date >= today);
  const [day, setDay] = useState(() =>
    s.dayNumber && open.some((d) => d.dayNumber === s.dayNumber)
      ? s.dayNumber
      : (open[0]?.dayNumber ?? 1),
  );
  const target = days.find((d) => d.dayNumber === day);
  const done = add.isSuccess;
  return (
    <motion.li
      initial={fresh ? { opacity: 0, x: -10 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: fresh ? 0.4 + i * 0.08 : 0, duration: 0.35, ease: ease.out }}
      className="group flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5 shadow-sm transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-card"
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-lg text-[12px] font-semibold text-white"
        style={{ background: dayColor(day) }}
      >
        D{day}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold">{s.title}</p>
        <p className="flex items-center gap-2 truncate text-[12px] text-text-muted">
          {s.startTime && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="size-3" aria-hidden /> {s.startTime}
              {s.endTime && `–${s.endTime}`}
            </span>
          )}
          {s.notes && <span className="truncate">{s.notes}</span>}
        </p>
        {add.error && <p className="text-[12px] text-danger">{add.error.message}</p>}
      </div>
      {open.length > 1 && !done && (
        <select
          aria-label={`Day for ${s.title}`}
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          className="h-8 rounded-md border border-border bg-bg px-1 text-[12px]"
        >
          {open.map((d) => (
            <option key={d.date} value={d.dayNumber}>
              Day {d.dayNumber}
            </option>
          ))}
        </select>
      )}
      <motion.button
        type="button"
        disabled={done || add.isPending || !target}
        whileTap={{ scale: 0.9 }}
        onClick={() =>
          target &&
          add.mutate({
            date: target.date,
            title: s.title,
            ...(s.startTime ? { startTime: s.startTime } : {}),
            ...(s.startTime && s.endTime ? { endTime: s.endTime } : {}),
            ...(s.notes ? { notes: s.notes } : {}),
          })
        }
        aria-label={done ? `${s.title} added` : `Add ${s.title} to day ${day}`}
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full transition-colors',
          done
            ? 'bg-success text-white'
            : 'bg-primary-soft text-primary hover:bg-primary hover:text-white',
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={done ? 'y' : 'n'}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0 }}
            transition={spring.bouncy}
          >
            {done ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Plus className="size-4" aria-hidden />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </motion.li>
  );
}
