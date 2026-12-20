import {
  currencyExponent,
  formatMinor,
  parseMoneyInput,
  planningToday,
  type Destination,
  type Itinerary,
  type ItineraryDay,
  type ItineraryItem,
  type TripWithMembership,
} from '@rendezvous/shared';
import {
  ArrowDown,
  Map as MapIcon,
  Sparkles,
  ArrowUp,
  Check,
  Clock,
  GripVertical,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ErrorState, Loading } from '@/components/ui/states';
import { useDestinations } from '@/features/destinations/api';
import {
  useAddItem,
  useDeleteItem,
  useItinerary,
  useMoveItem,
  useUpdateItem,
} from '@/features/itinerary/api';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';
import { MapView } from '@/features/map/MapView';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const ease = [0.22, 1, 0.36, 1] as const;
const dayColor = (n: number) => `var(--day-${((n - 1) % 3) + 1})`;
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** Minor units → plain decimal for an input (no grouping, so parseMoneyInput round-trips). */
const toInput = (minor: number, currency: string) =>
  (minor / 10 ** currencyExponent(currency)).toFixed(currencyExponent(currency));

function conflictMessage(e: unknown) {
  if (e instanceof ApiError && e.code === 'VERSION_CONFLICT')
    return 'Someone else just changed this stop — showing the latest version.';
  return e instanceof Error ? e.message : 'Something went wrong';
}

export function ItineraryPage() {
  const { tripId = '' } = useParams();
  const { trip } = useOutletContext<TripWithMembership>();
  const q = useItinerary(tripId);
  const [date, setDate] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'map' | 'ai'>('map');
  const dests = useDestinations(tripId);

  if (q.isPending) return <Loading rows={4} />;
  if (q.error) return <ErrorState error={q.error} retry={q.refetch} />;
  const it = q.data;
  const day =
    it.days.find((d) => d.date === date) ?? it.days.find((d) => d.items.length) ?? it.days[0]!;
  const stops = it.days.reduce((n, d) => n + d.items.length, 0);
  const total = it.days
    .flatMap((d) => d.items)
    .reduce(
      (s, i) => s + (i.includeInBudget && i.status === 'planned' ? (i.estimatedCostMinor ?? 0) : 0),
      0,
    );

  return (
    <div className="flex flex-col gap-6">
      <Stats days={it.days.length} stops={stops} total={formatMinor(total, trip.currency)} />
      <DayRail days={it.days} current={day.date} onPick={setDate} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={day.date}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease }}
            className="min-w-0"
          >
            <DayTimeline
              tripId={tripId}
              it={it}
              day={day}
              currency={trip.currency}
              focusId={focusId}
              onFocus={setFocusId}
            />
          </motion.div>
        </AnimatePresence>
        <SidePanel
          tab={panel}
          onTab={setPanel}
          map={
            <div className="h-full overflow-hidden rounded-2xl border border-border">
              <MapView
                className="h-full"
                selectedId={focusId}
                onSelect={setFocusId}
                markers={day.items.flatMap((i, n) =>
                  i.place
                    ? [
                        {
                          id: i.id,
                          lat: i.place.latitude,
                          lng: i.place.longitude,
                          label: `${n + 1}. ${i.title}`,
                          render: (sel: boolean) => (
                            <motion.span
                              initial={{ scale: 0, y: -12 }}
                              animate={{ scale: sel ? 1.3 : 1, y: 0 }}
                              transition={{
                                type: 'spring',
                                stiffness: 420,
                                damping: 18,
                                delay: n * 0.05,
                              }}
                              className="grid size-7 place-items-center rounded-full border-2 border-white text-[12px] font-semibold text-white shadow-md"
                              style={{ background: dayColor(day.dayNumber) }}
                            >
                              {n + 1}
                            </motion.span>
                          ),
                        },
                      ]
                    : [],
                )}
              />
            </div>
          }
          ai={
            <AssistantPanel
              tripId={tripId}
              days={it.days}
              destinations={(dests.data ?? [])
                .filter((d) => d.status !== 'rejected')
                .map((d) => d.title)}
              className="h-full"
            />
          }
        />
      </div>
    </div>
  );
}

function Stats({ days, stops, total }: { days: number; stops: number; total: string }) {
  const cells = [
    { label: 'Days', value: String(days) },
    { label: 'Stops', value: String(stops) },
    { label: 'Est. spend', value: total, note: 'calculated' },
  ];
  return (
    <dl className="grid grid-cols-3 gap-3">
      {cells.map((c, i) => (
        <motion.div
          key={c.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.06, duration: 0.4, ease }}
          className="min-w-0 rounded-lg border border-border bg-surface px-3 py-3 sm:px-4"
        >
          <dt className="truncate text-[12px] text-text-muted">{c.label}</dt>
          <dd className="mt-0.5 truncate font-serif text-[17px] font-semibold tabular-nums sm:text-[22px]">
            <motion.span
              key={c.value}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-block"
            >
              {c.value}
            </motion.span>
          </dd>
          {c.note && <dd className="text-[11px] text-text-faint">{c.note}</dd>}
        </motion.div>
      ))}
    </dl>
  );
}

function DayRail({
  days,
  current,
  onPick,
}: {
  days: ItineraryDay[];
  current: string;
  onPick: (d: string) => void;
}) {
  useEffect(() => {
    document
      .getElementById(`day-${current}`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [current]);
  return (
    <nav aria-label="Trip days" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ol className="flex gap-2">
        {days.map((d) => {
          const active = d.date === current;
          return (
            <li key={d.date}>
              <button
                id={`day-${d.date}`}
                type="button"
                onClick={() => onPick(d.date)}
                aria-current={active ? 'date' : undefined}
                className={cn(
                  'relative flex min-w-[84px] flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors',
                  active
                    ? 'border-transparent text-white'
                    : 'border-border bg-surface hover:border-border-strong',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="day-rail-pill"
                    className="absolute inset-0 rounded-lg"
                    style={{ background: dayColor(d.dayNumber) }}
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                )}
                <span
                  className={cn(
                    'relative whitespace-nowrap text-[11px] font-medium uppercase tracking-wide',
                    !active && 'text-text-muted',
                  )}
                >
                  Day {d.dayNumber} · {weekday.format(utc(d.date))}
                </span>
                <span className="relative font-serif text-[17px] font-semibold">
                  {dayMonth.format(utc(d.date))}
                </span>
                <span
                  className="relative mt-1 flex h-4 items-center gap-0.5"
                  aria-label={`${d.items.length} stops`}
                >
                  {d.items.length === 0 ? (
                    <span
                      className={cn('text-[11px]', active ? 'text-white/80' : 'text-text-faint')}
                    >
                      free
                    </span>
                  ) : (
                    d.items
                      .slice(0, 6)
                      .map((i) => (
                        <span
                          key={i.id}
                          className={cn('size-1.5 rounded-full', active ? 'bg-white' : '')}
                          style={active ? undefined : { background: dayColor(d.dayNumber) }}
                        />
                      ))
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function DayTimeline({
  tripId,
  it,
  day,
  currency,
  focusId,
  onFocus,
}: {
  tripId: string;
  it: Itinerary;
  day: ItineraryDay;
  currency: string;
  focusId: string | null;
  onFocus: (id: string) => void;
}) {
  const move = useMoveItem(tripId);
  const serverOrder = useMemo(() => day.items.map((i) => i.id), [day.items]);
  const [order, setOrder] = useState(serverOrder);
  const [dragging, setDragging] = useState(false);
  // Follow the server unless the user is mid-drag.
  const [prevServer, setPrevServer] = useState(serverOrder);
  if (!dragging && prevServer !== serverOrder) {
    setPrevServer(serverOrder);
    setOrder(serverOrder);
  }
  const byId = new Map(day.items.map((i) => [i.id, i]));

  const commit = (id: string, next: string[]) => {
    const at = next.indexOf(id);
    if (next.join() === serverOrder.join()) return;
    const item = byId.get(id)!;
    move.mutate({
      id,
      toDate: day.date,
      version: item.version,
      order: next,
      ...(at > 0 ? { afterItemId: next[at - 1]! } : { beforeItemId: next[1]! }),
    });
  };
  const nudge = (id: string, delta: -1 | 1) => {
    const at = order.indexOf(id);
    const to = at + delta;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[at], next[to]] = [next[to]!, next[at]!];
    setOrder(next);
    commit(id, next);
  };

  return (
    <section aria-label={`Day ${day.dayNumber} plan`}>
      <AnimatePresence>
        {move.error && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            role="alert"
            className="mb-3 rounded-md border border-warning bg-accent-soft px-3 py-2 text-[13px]"
          >
            {conflictMessage(move.error)}
          </motion.p>
        )}
      </AnimatePresence>

      {order.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-lg border border-dashed border-border-strong px-6 py-10 text-center"
        >
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="mx-auto grid size-12 place-items-center rounded-full"
            style={{ background: dayColor(day.dayNumber), color: 'white' }}
          >
            <MapPin className="size-5" aria-hidden />
          </motion.div>
          <p className="mt-3 font-serif text-[18px] font-semibold">
            Day {day.dayNumber} is wide open
          </p>
          <p className="mt-1 text-text-muted">Add the first stop, or pull one in from Discover.</p>
        </motion.div>
      ) : (
        <Reorder.Group
          axis="y"
          values={order}
          onReorder={setOrder}
          className="relative flex flex-col gap-3"
        >
          <motion.span
            aria-hidden
            className="absolute top-4 bottom-4 left-[67px] w-px origin-top bg-border"
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.6, ease }}
          />
          {order.map((id, n) => {
            const item = byId.get(id);
            return item ? (
              <ItemCard
                key={id}
                tripId={tripId}
                it={it}
                item={item}
                n={n}
                count={order.length}
                color={dayColor(day.dayNumber)}
                currency={currency}
                focused={focusId === id}
                onFocus={() => onFocus(id)}
                onDragStart={() => setDragging(true)}
                onDragEnd={() => {
                  setDragging(false);
                  commit(id, order);
                }}
                onNudge={(d) => nudge(id, d)}
              />
            ) : null;
          })}
        </Reorder.Group>
      )}
      {day.date < planningToday() ? (
        <p className="mt-4 pl-[60px] text-[13px] text-text-muted">
          This day has passed — it can’t be changed.
        </p>
      ) : (
        <AddStop
          tripId={tripId}
          date={day.date}
          canEdit={it.canEdit}
          currency={currency}
          afterItemId={order.at(-1)}
        />
      )}
    </section>
  );
}

function ItemCard({
  tripId,
  it,
  item,
  n,
  count,
  color,
  currency,
  focused,
  onFocus,
  onDragStart,
  onDragEnd,
  onNudge,
}: {
  tripId: string;
  it: Itinerary;
  item: ItineraryItem;
  n: number;
  count: number;
  color: string;
  currency: string;
  focused: boolean;
  onFocus: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onNudge: (d: -1 | 1) => void;
}) {
  const controls = useDragControls();
  const [editing, setEditing] = useState(false);
  const move = useMoveItem(tripId);
  const del = useDeleteItem(tripId);
  const proposed = item.status === 'proposed';

  return (
    <Reorder.Item
      value={item.id}
      dragListener={false}
      dragControls={controls}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      layout="position"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -30 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, delay: Math.min(n, 8) * 0.05 }}
      whileDrag={{ scale: 1.02, boxShadow: '0 18px 40px -12px rgb(0 0 0 / 0.25)', zIndex: 5 }}
      className="relative flex gap-3"
    >
      <div className="w-12 shrink-0 pt-3 text-right text-[12px] leading-tight text-text-muted tabular-nums">
        {item.startTime ? (
          <>
            <span className="block font-semibold text-text">{item.startTime}</span>
            {item.endTime && <span>{item.endTime}</span>}
          </>
        ) : (
          <span>Any&shy;time</span>
        )}
      </div>
      <motion.span
        className="relative z-[1] mt-3 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white ring-4 ring-bg"
        style={{ background: color }}
        animate={{ scale: focused ? 1.2 : 1 }}
      >
        {/* keyed on position so the number pops when a reorder lands */}
        <motion.span
          key={n}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 18 }}
        >
          {n + 1}
        </motion.span>
      </motion.span>

      <motion.article
        layout
        onClick={onFocus}
        whileHover={{ y: -2 }}
        className={cn(
          'group min-w-0 flex-1 rounded-xl border bg-surface p-3 shadow-sm transition-[border-color,box-shadow] hover:shadow-md',
          focused ? 'border-primary ring-1 ring-primary' : 'border-border',
          proposed && 'border-dashed bg-bg-subtle',
        )}
      >
        <div className="flex flex-wrap items-start gap-2">
          {it.canEdit || proposed ? (
            <button
              type="button"
              aria-label={`Drag to reorder ${item.title}`}
              onPointerDown={(e) => controls.start(e)}
              className="-ml-1 cursor-grab touch-none rounded p-1 text-text-faint hover:text-text active:cursor-grabbing"
            >
              <GripVertical className="size-4" aria-hidden />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
              {item.title}
              {proposed && (
                <span className="rounded-sm border border-dashed border-border-strong px-1.5 text-[11px] font-medium text-text-muted">
                  Proposed
                </span>
              )}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-text-muted">
              {item.place && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{item.place.name}</span>
                </span>
              )}
              {item.durationMinutes && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden /> {item.durationMinutes} min
                </span>
              )}
              {item.estimatedCostMinor !== null && (
                <span className="tabular-nums">
                  ~{formatMinor(item.estimatedCostMinor, currency)} est.
                </span>
              )}
            </p>
            {item.notes && !editing && <p className="mt-1.5 text-[13px] text-text">{item.notes}</p>}
          </div>
          <div className="-mb-1 flex w-full shrink-0 items-center justify-end gap-0.5 border-t border-border pt-1 opacity-100 md:mb-0 md:w-auto md:border-0 md:pt-0 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            <IconBtn label="Move up" disabled={n === 0} onClick={() => onNudge(-1)}>
              <ArrowUp className="size-4" />
            </IconBtn>
            <IconBtn label="Move down" disabled={n === count - 1} onClick={() => onNudge(1)}>
              <ArrowDown className="size-4" />
            </IconBtn>
            <IconBtn label={`Edit ${item.title}`} onClick={() => setEditing((e) => !e)}>
              <Pencil className="size-4" />
            </IconBtn>
            <IconBtn
              label={`Delete ${item.title}`}
              onClick={() => del.mutate({ id: item.id, version: item.version })}
            >
              <Trash2 className="size-4" />
            </IconBtn>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {editing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease }}
              className="overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <EditItem
                tripId={tripId}
                it={it}
                item={item}
                currency={currency}
                onDone={() => setEditing(false)}
                onMoveDay={(toDate) => move.mutate({ id: item.id, toDate, version: item.version })}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {(del.error || move.error) && (
          <p className="mt-2 text-[13px] text-danger">{conflictMessage(del.error ?? move.error)}</p>
        )}
      </motion.article>
    </Reorder.Item>
  );
}

function IconBtn({
  label,
  children,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...p}
      onClick={(e) => {
        e.stopPropagation();
        p.onClick?.(e);
      }}
      className="grid size-8 place-items-center rounded-md text-text-muted transition-colors hover:bg-bg-subtle hover:text-text disabled:opacity-30"
    >
      {children}
    </button>
  );
}

const input = 'h-9 w-full rounded-sm border border-border-strong bg-surface px-2 text-[14px]';

function EditItem({
  tripId,
  it,
  item,
  currency,
  onDone,
  onMoveDay,
}: {
  tripId: string;
  it: Itinerary;
  item: ItineraryItem;
  currency: string;
  onDone: () => void;
  onMoveDay: (date: string) => void;
}) {
  const update = useUpdateItem(tripId);
  const [title, setTitle] = useState(item.title);
  const [start, setStart] = useState(item.startTime ?? '');
  const [end, setEnd] = useState(item.endTime ?? '');
  const [cost, setCost] = useState(
    item.estimatedCostMinor === null ? '' : toInput(item.estimatedCostMinor, currency),
  );
  const [notes, setNotes] = useState(item.notes ?? '');
  const costMinor = cost.trim() ? parseMoneyInput(cost, currency) : null;
  const badTime = !!start && !!end && end <= start;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (badTime || (cost.trim() && costMinor === null)) return;
    update.mutate(
      {
        id: item.id,
        version: item.version,
        title: title.trim(),
        startTime: start || null,
        endTime: end || null,
        estimatedCostMinor: costMinor,
        notes: notes.trim() || null,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form
      onSubmit={submit}
      className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-[13px]"
    >
      <label className="col-span-2 flex flex-col gap-1">
        Title
        <input
          className={input}
          value={title}
          required
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        Starts
        <input
          type="time"
          className={input}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        Ends
        <input
          type="time"
          className={cn(input, badTime && 'border-danger')}
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          aria-invalid={badTime || undefined}
        />
      </label>
      <label className="flex flex-col gap-1">
        Est. cost ({currency})
        <input
          inputMode="decimal"
          className={input}
          value={cost}
          onChange={(e) => setCost(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        Move to day
        <select className={input} value={item.date} onChange={(e) => onMoveDay(e.target.value)}>
          {it.days.map((d) => (
            <option key={d.date} value={d.date}>
              Day {d.dayNumber} · {dayMonth.format(utc(d.date))}
            </option>
          ))}
        </select>
      </label>
      <label className="col-span-2 flex flex-col gap-1">
        Notes
        <textarea
          className={cn(input, 'h-16 py-1.5')}
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {badTime && <p className="col-span-2 text-danger">End time must be after the start time.</p>}
      {update.error && <p className="col-span-2 text-danger">{conflictMessage(update.error)}</p>}
      <div className="col-span-2 flex justify-end gap-2">
        {it.canEdit && item.status === 'proposed' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              update.mutate(
                { id: item.id, version: item.version, status: 'planned' },
                { onSuccess: onDone },
              )
            }
          >
            <Check className="size-4" aria-hidden /> Accept proposal
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}

function AddStop({
  tripId,
  date,
  canEdit,
  currency,
  afterItemId,
}: {
  tripId: string;
  date: string;
  canEdit: boolean;
  currency: string;
  afterItemId?: string;
}) {
  const [open, setOpen] = useState(false);
  const add = useAddItem(tripId);
  const dests = useDestinations(tripId);
  const options = (dests.data ?? []).filter((d) => d.status !== 'rejected');
  const [destId, setDestId] = useState('');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [cost, setCost] = useState('');
  const costMinor = cost.trim() ? parseMoneyInput(cost, currency) : undefined;
  const badTime = !!start && !!end && end <= start;

  const pick = (d: Destination | undefined) => {
    setDestId(d?.id ?? '');
    if (d) {
      setTitle(d.title);
      if (d.estimatedCostMinor !== null && !cost) setCost(toInput(d.estimatedCostMinor, currency));
    }
  };
  const reset = () => {
    setOpen(false);
    setDestId('');
    setTitle('');
    setStart('');
    setEnd('');
    setCost('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || badTime || costMinor === null) return;
    add.mutate(
      {
        date,
        title: title.trim(),
        ...(destId ? { destinationId: destId } : {}),
        ...(start ? { startTime: start } : {}),
        ...(end ? { endTime: end } : {}),
        ...(costMinor !== undefined ? { estimatedCostMinor: costMinor } : {}),
        ...(afterItemId ? { afterItemId } : {}),
      },
      { onSuccess: reset },
    );
  };

  return (
    <div className="mt-4 pl-[60px]">
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.button
            key="btn"
            type="button"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong py-3 text-[14px] font-medium text-text-muted transition-colors hover:border-primary hover:text-primary"
          >
            <Plus className="size-4" aria-hidden /> {canEdit ? 'Add a stop' : 'Propose a stop'}
          </motion.button>
        ) : (
          <motion.form
            key="form"
            onSubmit={submit}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease }}
            className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface p-3 text-[13px] shadow-sm"
            aria-label="New stop"
          >
            {options.length > 0 && (
              <label className="col-span-2 flex flex-col gap-1">
                From Discover
                <select
                  className={input}
                  value={destId}
                  onChange={(e) => pick(options.find((d) => d.id === e.target.value))}
                >
                  <option value="">— A new stop —</option>
                  {options.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title} ({d.status})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="col-span-2 flex flex-col gap-1">
              Title
              <input
                className={input}
                autoFocus
                value={title}
                required
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Breakfast at the bakery"
              />
            </label>
            <label className="flex flex-col gap-1">
              Starts
              <input
                type="time"
                className={input}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              Ends
              <input
                type="time"
                className={cn(input, badTime && 'border-danger')}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              Est. cost ({currency}) · optional
              <input
                inputMode="decimal"
                className={cn(input, costMinor === null && 'border-danger')}
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
            </label>
            {badTime && (
              <p className="col-span-2 text-danger">End time must be after the start time.</p>
            )}
            {add.error && <p className="col-span-2 text-danger">{conflictMessage(add.error)}</p>}
            <div className="col-span-2 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={reset}>
                <X className="size-4" aria-hidden /> Cancel
              </Button>
              <Button type="submit" loading={add.isPending}>
                {canEdit ? 'Add stop' : 'Propose'}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Map ⇄ AI Planner, sharing one sticky column (segmented control with a sliding pill). */
function SidePanel({
  tab,
  onTab,
  map,
  ai,
}: {
  tab: 'map' | 'ai';
  onTab: (t: 'map' | 'ai') => void;
  map: React.ReactNode;
  ai: React.ReactNode;
}) {
  const tabs = [
    { id: 'map' as const, label: 'Day map', icon: MapIcon },
    { id: 'ai' as const, label: 'AI Planner', icon: Sparkles },
  ];
  return (
    <div className="flex flex-col gap-3 lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]">
      <div
        role="tablist"
        aria-label="Side panel"
        className="inline-flex self-start rounded-full border border-border bg-surface p-1 shadow-sm"
      >
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium"
          >
            {tab === id && (
              <motion.span
                layoutId="itin-side-pill"
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ type: 'spring', stiffness: 520, damping: 34 }}
              />
            )}
            <Icon
              className={cn('relative size-4', tab === id ? 'text-[#f3d7c2]' : 'text-text-muted')}
              aria-hidden
            />
            <span className={cn('relative', tab === id ? 'text-white' : 'text-text-muted')}>
              {label}
            </span>
          </button>
        ))}
      </div>
      <div className="relative h-[560px] min-h-0 lg:h-auto lg:flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            role="tabpanel"
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ duration: 0.25, ease }}
            className="absolute inset-0"
          >
            {tab === 'map' ? map : ai}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
