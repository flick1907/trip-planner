import { Clock, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Stop } from '../content';

export function ItineraryList({
  stops,
  dayIndex,
  selectedId,
  onSelect,
}: {
  stops: Stop[];
  dayIndex: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ol className="relative flex flex-col gap-2">
      {stops.map((s, i) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => onSelect(s.id)}
            aria-pressed={s.id === selectedId}
            className={cn(
              'flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors',
              s.id === selectedId
                ? 'border-primary bg-primary-soft'
                : 'border-border bg-surface hover:bg-bg-subtle',
              s.status === 'proposed' && s.id !== selectedId && 'border-dashed',
            )}
          >
            <span
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-medium text-primary-fg"
              style={{ background: `var(--day-${dayIndex + 1})` }}
              aria-hidden
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{s.title}</span>
                {s.status === 'proposed' && <Badge tone="accent">Proposed</Badge>}
              </span>
              <span className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-text-muted tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" strokeWidth={1.75} aria-hidden />
                  {s.time}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" strokeWidth={1.75} aria-hidden />
                  {s.place}
                </span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
