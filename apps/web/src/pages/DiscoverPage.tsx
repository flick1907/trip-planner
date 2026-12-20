import {
  can,
  destinationCategory,
  formatMinor,
  parseMoneyInput,
  type Destination,
  type DestinationStatus,
  type PlaceResult,
  type TripWithMembership,
} from '@rendezvous/shared';
import { MapPin, Search, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useOutletContext, useParams } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm';
import { Field } from '@/components/ui/field';
import { ErrorState, Loading } from '@/components/ui/states';
import {
  useCreateDestination,
  useDeleteDestination,
  useDestinations,
  usePlaceSearch,
  useUpdateDestination,
} from '@/features/destinations/api';
import { TripTimingCard } from '@/features/insights/TripTimingCard';
import { RecommendedStrip } from '@/features/recommendations/RecommendedStrip';
import { MapView } from '@/features/map/MapView';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const STATUSES: DestinationStatus[] = ['suggested', 'shortlisted', 'confirmed', 'rejected'];
const STATUS_TONE = {
  suggested: 'soft',
  shortlisted: 'accent',
  confirmed: 'filled',
  rejected: 'muted',
} as const;

export function DiscoverPage() {
  const { tripId = '' } = useParams();
  const { trip, membership: me } = useOutletContext<TripWithMembership>();
  const list = useDestinations(tripId);
  const [picked, setPicked] = useState<PlaceResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapDown, setMapDown] = useState(false);

  const items = list.data ?? [];
  const sel = items.find((d) => d.id === selectedId);
  const focus = picked
    ? { name: picked.name, lat: picked.latitude, lng: picked.longitude }
    : sel && { name: sel.place.name, lat: sel.place.latitude, lng: sel.place.longitude };
  return (
    <div className="flex flex-col gap-8">
      <RecommendedStrip
        tripId={tripId}
        startDate={trip.startDate}
        endDate={trip.endDate}
        existing={items}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <PlaceSearch
            onPick={(p) => {
              setPicked(p);
              setSelectedId('picked');
            }}
          />
          <AnimatePresence initial={false}>
            {picked && (
              <motion.div
                key={picked.providerPlaceId}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <SuggestForm
                  key={picked.providerPlaceId}
                  tripId={tripId}
                  place={picked}
                  currency={trip.currency}
                  onDone={() => setPicked(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait">
            {focus && (
              <motion.div
                key={`${focus.lat},${focus.lng}`}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
              >
                <TripTimingCard {...focus} startDate={trip.startDate} endDate={trip.endDate} />
              </motion.div>
            )}
          </AnimatePresence>
          <section aria-labelledby="dest-h">
            <h2 id="dest-h" className="mb-3 text-[17px] font-semibold">
              Suggestions{' '}
              {items.length > 0 && (
                <span className="text-text-muted tabular-nums">· {items.length}</span>
              )}
            </h2>
            {list.isPending ? (
              <Loading rows={2} />
            ) : list.error ? (
              <ErrorState error={list.error} retry={list.refetch} />
            ) : items.length === 0 ? (
              <p className="rounded-md border border-dashed border-border-strong p-6 text-center text-text-muted">
                Nothing suggested yet. Search for a place above to start the shortlist.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                <AnimatePresence initial={true}>
                  {items.map((d, i) => (
                    <DestinationRow
                      key={d.id}
                      d={d}
                      tripId={tripId}
                      selected={d.id === selectedId}
                      onSelect={() => setSelectedId(d.id)}
                      canEdit={
                        d.suggestedByMemberId === me.id || can(me.role, 'destination.editAny')
                      }
                      canConfirm={can(me.role, 'destination.confirm')}
                      index={i}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>
        </div>
        <div className="h-[360px] overflow-hidden rounded-lg border border-border lg:sticky lg:top-4 lg:h-[calc(100vh-12rem)]">
          {mapDown ? (
            <p className="grid h-full place-items-center p-6 text-center text-text-muted">
              The map is unavailable right now. The list still works.
            </p>
          ) : (
            <MapView
              className="h-full"
              selectedId={selectedId}
              onSelect={setSelectedId}
              onUnavailable={() => setMapDown(true)}
              markers={[
                ...items.map((d, i) => ({
                  id: d.id,
                  lat: d.place.latitude,
                  lng: d.place.longitude,
                  label: d.title,
                  render: (sel: boolean) => (
                    <Pin n={i + 1} sel={sel} muted={d.status === 'rejected'} />
                  ),
                })),
                ...(picked
                  ? [
                      {
                        id: 'picked',
                        lat: picked.latitude,
                        lng: picked.longitude,
                        label: `New: ${picked.name}`,
                        render: () => <Pin n="+" sel />,
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Pin({ n, sel, muted }: { n: number | string; sel?: boolean; muted?: boolean }) {
  return (
    <motion.span
      initial={{ scale: 0, y: -16, opacity: 0 }}
      animate={{ scale: sel ? 1.25 : 1, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 18 }}
      className={cn(
        'grid size-7 place-items-center rounded-full border-2 border-white text-[12px] font-semibold shadow-md',
        sel
          ? 'bg-accent text-white'
          : muted
            ? 'bg-text-faint text-white'
            : 'bg-primary text-primary-fg',
      )}
    >
      {n}
    </motion.span>
  );
}

/** Combobox per WAI-ARIA APG: input owns a listbox, arrow keys move, Enter picks. */
function PlaceSearch({ onPick }: { onPick: (p: PlaceResult) => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  useEffect(() => {
    const t = setTimeout(() => setQ(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  const search = usePlaceSearch(q);
  const results = q.trim().length >= 3 ? (search.data?.results ?? []) : [];
  const show = open && text.trim().length >= 3;

  const pick = (p: PlaceResult) => {
    onPick(p);
    setOpen(false);
    setText('');
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && results[active]) pick(results[active]);
    else if (e.key === 'Escape') setOpen(false);
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative">
      <label htmlFor={`${listId}-in`} className="mb-1.5 block text-[13px] font-medium">
        Find a place
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-faint"
          aria-hidden
        />
        <input
          id={`${listId}-in`}
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="A town, lake, museum, restaurant…"
          className="h-11 w-full rounded-md border border-border-strong bg-surface pr-3 pl-9"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
      </div>
      <AnimatePresence>
        {show && (
          <motion.ul
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ originY: 0 }}
            id={listId}
            role="listbox"
            className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-md border border-border bg-surface p-1 shadow-lg"
          >
            {search.isFetching && results.length === 0 ? (
              <li className="px-3 py-2 text-text-muted">Searching…</li>
            ) : search.error ? (
              <li className="px-3 py-2 text-danger">
                {search.error instanceof ApiError && search.error.status === 503
                  ? 'Place search is temporarily unavailable.'
                  : 'Search failed. Try again.'}
              </li>
            ) : results.length === 0 ? (
              <li className="px-3 py-2 text-text-muted">
                {search.isFetching ? 'Searching…' : 'No places found.'}
              </li>
            ) : (
              results.map((r, i) => (
                <motion.li
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  key={r.providerPlaceId}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    e.preventDefault(); // keep focus so blur doesn't close before click
                    pick(r);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    'flex cursor-pointer gap-2 rounded-sm px-3 py-2',
                    i === active && 'bg-primary-soft',
                  )}
                >
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    {r.address && (
                      <span className="block truncate text-[13px] text-text-muted">
                        {r.address}
                      </span>
                    )}
                  </span>
                </motion.li>
              ))
            )}
          </motion.ul>
        )}
      </AnimatePresence>
      <p className="mt-1.5 text-[12px] text-text-faint">
        Results from MapTiler · © OpenStreetMap contributors
      </p>
    </div>
  );
}

function SuggestForm({
  tripId,
  place,
  currency,
  onDone,
}: {
  tripId: string;
  place: PlaceResult;
  currency: string;
  onDone: () => void;
}) {
  const create = useCreateDestination(tripId);
  const [title, setTitle] = useState(place.name);
  const [category, setCategory] = useState<Destination['category']>('sightseeing');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const costMinor = cost.trim() ? parseMoneyInput(cost, currency) : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (costMinor === null || !title.trim()) return;
    create.mutate(
      {
        place: {
          provider: place.provider,
          providerPlaceId: place.providerPlaceId,
          name: place.name,
          ...(place.address ? { address: place.address } : {}),
          latitude: place.latitude,
          longitude: place.longitude,
        },
        title: title.trim(),
        category,
        ...(costMinor !== undefined ? { estimatedCostMinor: costMinor } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
      aria-label="Suggest this place"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] text-text-muted">Suggesting</p>
          <p className="truncate font-medium">{place.address ?? place.name}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="px-2"
          onClick={onDone}
          aria-label="Cancel suggestion"
        >
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      <Field
        label="Title"
        value={title}
        maxLength={120}
        required
        onChange={(e) => setTitle(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dest-cat" className="text-[13px] font-medium">
            Category
          </label>
          <select
            id="dest-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value as Destination['category'])}
            className="h-10 rounded-sm border border-border-strong bg-surface px-2 capitalize"
          >
            {destinationCategory.options.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <Field
          label={`Est. cost (${currency})`}
          inputMode="decimal"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          error={costMinor === null ? 'Enter an amount like 120.50' : undefined}
          hint="Optional · an estimate"
        />
      </div>
      <Field
        label="Notes"
        value={notes}
        maxLength={2000}
        onChange={(e) => setNotes(e.target.value)}
        hint="Optional"
      />
      {create.error && <p className="text-[13px] text-danger">{create.error.message}</p>}
      <Button type="submit" loading={create.isPending}>
        Suggest to the group
      </Button>
    </form>
  );
}

function DestinationRow({
  d,
  tripId,
  selected,
  onSelect,
  canEdit,
  canConfirm,
  index,
}: {
  index: number;
  d: Destination;
  tripId: string;
  selected: boolean;
  onSelect: () => void;
  canEdit: boolean;
  canConfirm: boolean;
}) {
  const update = useUpdateDestination(tripId);
  const del = useDeleteDestination(tripId);
  const [confirmDel, setConfirmDel] = useState(false);
  // 'confirmed' is admin-only; the server enforces this too.
  const statuses = STATUSES.filter(
    (s) => canConfirm || s !== 'confirmed' || d.status === 'confirmed',
  );
  const err = update.error ?? del.error;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
      transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2 }}
      className={cn(
        'rounded-md border bg-surface p-3 transition-[border-color,box-shadow] hover:shadow-md',
        selected ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="block w-full text-left"
        aria-pressed={selected}
      >
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{d.title}</span>
          <Badge tone={STATUS_TONE[d.status]}>{d.status}</Badge>
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-text-muted">
          <span className="capitalize">{d.category}</span>
          {d.estimatedCostMinor !== null && d.currency && (
            <span className="tabular-nums">
              {' '}
              · ~{formatMinor(d.estimatedCostMinor, d.currency)} est.
            </span>
          )}
          {d.place.address && <> · {d.place.address}</>}
        </span>
      </button>
      {canEdit && (
        <div className="mt-2 flex items-center gap-2">
          <label className="sr-only" htmlFor={`st-${d.id}`}>
            Status of {d.title}
          </label>
          <select
            id={`st-${d.id}`}
            value={d.status}
            disabled={update.isPending || (d.status === 'confirmed' && !canConfirm)}
            onChange={(e) =>
              update.mutate({
                id: d.id,
                version: d.version,
                status: e.target.value as DestinationStatus,
              })
            }
            className="h-9 rounded-sm border border-border-strong bg-surface px-2 text-[13px] capitalize"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <Button
            variant="ghost"
            className="ml-auto px-2"
            onClick={() => setConfirmDel(true)}
            aria-label={`Remove ${d.title}`}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      )}
      {err && (
        <p className="mt-2 text-[13px] text-danger">
          {err instanceof ApiError && err.code === 'VERSION_CONFLICT'
            ? 'Someone else changed this — refreshed.'
            : err.message}
        </p>
      )}
      <ConfirmDialog
        open={confirmDel}
        title={`Remove “${d.title}”?`}
        confirmLabel="Remove"
        destructive
        busy={del.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={() => del.mutate(d.id, { onSettled: () => setConfirmDel(false) })}
      >
        It disappears from the group's suggestions.
      </ConfirmDialog>
    </motion.li>
  );
}
