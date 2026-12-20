import type { PlaceResult } from '@rendezvous/shared';
import { MapPin, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { usePlaceSearch } from '@/features/destinations/api';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Combobox per WAI-ARIA APG: input owns a listbox, arrow keys move, Enter picks. */
export function PlaceSearch({
  onPick,
  label = 'Find a place',
  placeholder = 'A town, lake, museum, restaurant…',
}: {
  onPick: (p: PlaceResult) => void;
  label?: string;
  placeholder?: string;
}) {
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
        {label}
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
          placeholder={placeholder}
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
