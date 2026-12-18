import type { Stop } from '../content';

const dayColor = (d: number) => `var(--day-${d + 1})`;

/** Stylised, illustrative map — not real tiles. Pins are buttons synced with the itinerary list. */
export function MapView({
  days,
  activeDay,
  selectedId,
  onSelect,
}: {
  days: { label: string; stops: Stop[] }[];
  activeDay: number;
  selectedId: string | null;
  onSelect: (dayIndex: number, id: string) => void;
}) {
  return (
    <div className="relative h-full min-h-[260px] overflow-hidden rounded-md border border-border bg-bg-subtle">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        aria-hidden
      >
        <path d="M0 70 C20 60 30 75 50 68 S80 55 100 62 V100 H0Z" fill="var(--primary-soft)" />
        <path
          d="M0 30 C25 22 40 40 60 30 S90 20 100 26 V0 H0Z"
          fill="var(--surface)"
          opacity="0.7"
        />
        <path d="M64 10 C70 6 78 9 76 16 C74 22 66 21 64 16Z" fill="var(--info)" opacity="0.28" />
        {[18, 34, 50, 86].map((y) => (
          <path
            key={y}
            d={`M0 ${y} C30 ${y - 6} 60 ${y + 6} 100 ${y - 2}`}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="0.25"
          />
        ))}
        {days.map((d, di) =>
          di === activeDay ? (
            <polyline
              key={d.label}
              points={d.stops.map((s) => `${s.x},${s.y}`).join(' ')}
              fill="none"
              stroke={dayColor(di)}
              strokeWidth="2"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          ) : null,
        )}
      </svg>
      {days.map((d, di) =>
        d.stops.map((s, si) => {
          const active = di === activeDay;
          const selected = s.id === selectedId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(di, s.id)}
              aria-label={`${d.label}, stop ${si + 1}: ${s.title}, ${s.place}`}
              aria-pressed={selected}
              className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-surface font-medium text-primary-fg transition-[transform,opacity] duration-150 hover:scale-110 focus-visible:scale-110"
              style={{
                left: `${s.x}%`,
                top: `${s.y}%`,
                background: dayColor(di),
                opacity: active ? 1 : 0.35,
                width: selected ? 30 : 24,
                height: selected ? 30 : 24,
                fontSize: 11,
                zIndex: selected ? 2 : 1,
                boxShadow: selected ? '0 0 0 3px var(--surface), 0 0 0 4px var(--text)' : undefined,
              }}
            >
              {si + 1}
            </button>
          );
        }),
      )}
      <span className="absolute right-2 bottom-2 rounded-sm bg-surface/90 px-1.5 py-0.5 text-[10px] text-text-muted">
        Illustrative map
      </span>
    </div>
  );
}
