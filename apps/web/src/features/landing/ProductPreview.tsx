import { CalendarDays, Vote, Wallet } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { Avatars, PreviewLabel } from './Avatars';
import { days, sampleTrip } from './content';
import { BudgetPanel } from './preview/BudgetPanel';
import { ItineraryList } from './preview/ItineraryList';
import { MapView } from './preview/MapView';
import { PollPanel } from './preview/PollPanel';

const tabs = [
  { id: 'itinerary', label: 'Itinerary', icon: CalendarDays },
  { id: 'decisions', label: 'Decisions', icon: Vote },
  { id: 'money', label: 'Budget', icon: Wallet },
] as const;
type TabId = (typeof tabs)[number]['id'];

/** Interactive trip-workspace preview (WAI-ARIA tabs; arrow keys move between tabs). */
export function ProductPreview() {
  const [tab, setTab] = useState<TabId>('itinerary');
  const [day, setDay] = useState(0);
  const [selected, setSelected] = useState<string | null>(days[0]!.stops[1]!.id);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + tabs.length) % tabs.length;
    setTab(tabs[next]!.id);
    tabRefs.current[next]?.focus();
  };
  const pickDay = (i: number) => {
    setDay(i);
    setSelected(days[i]!.stops[0]!.id);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-pop">
      {/* Workspace header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
        <div className="min-w-0">
          <p className="font-serif text-[20px] leading-7 font-semibold">{sampleTrip.name}, Italy</p>
          <p className="text-[13px] text-text-muted tabular-nums">
            {sampleTrip.dates} · 7 days · {sampleTrip.currency}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Avatars />
          <PreviewLabel className="hidden sm:inline" />
        </div>
      </div>

      <div className="grid md:grid-cols-[168px_1fr]">
        <div
          role="tablist"
          aria-label="Workspace sections"
          aria-orientation="vertical"
          className="flex gap-1 overflow-x-auto border-b border-border p-2 md:flex-col md:border-r md:border-b-0"
        >
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-left text-[15px] transition-colors md:min-h-10',
                tab === t.id
                  ? 'bg-primary-soft font-medium text-text'
                  : 'text-text-muted hover:bg-bg-subtle hover:text-text',
              )}
            >
              <t.icon className="size-4" strokeWidth={1.75} aria-hidden />
              {t.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="p-4 md:p-5"
        >
          {tab === 'itinerary' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <div className="mb-3 flex gap-1" role="group" aria-label="Day">
                  {days.map((d, i) => (
                    <button
                      key={d.label}
                      type="button"
                      aria-pressed={day === i}
                      onClick={() => pickDay(i)}
                      className={cn(
                        'min-h-11 rounded-sm border px-2.5 text-[13px] whitespace-nowrap tabular-nums transition-colors md:min-h-8',
                        day === i
                          ? 'border-text bg-text text-surface'
                          : 'border-border text-text-muted hover:text-text',
                      )}
                    >
                      {d.label} <span className="hidden opacity-70 sm:inline">· {d.date}</span>
                    </button>
                  ))}
                </div>
                <ItineraryList
                  stops={days[day]!.stops}
                  dayIndex={day}
                  selectedId={selected}
                  onSelect={setSelected}
                />
              </div>
              <div className="h-[260px] lg:h-auto lg:min-h-[300px]">
                <MapView
                  days={days}
                  activeDay={day}
                  selectedId={selected}
                  onSelect={(di, id) => {
                    setDay(di);
                    setSelected(id);
                  }}
                />
              </div>
            </div>
          )}
          {tab === 'decisions' && <PollPanel />}
          {tab === 'money' && <BudgetPanel />}
        </div>
      </div>
    </div>
  );
}
