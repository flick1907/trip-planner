import { AlertTriangle, Check, FileText, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { budget, days, formatMoney, poll } from './content';

/** Small, static UI fragments that sit on each feature photo. Illustrative only. */
const card = 'w-[260px] rounded-md border border-border bg-surface p-3 text-[13px] shadow-pop';

export function FeatureVignette({ id }: { id: string }) {
  switch (id) {
    case 'itinerary':
      return (
        <div className={card}>
          <p className="flex items-center gap-1.5 text-warning">
            <AlertTriangle className="size-4" strokeWidth={1.75} aria-hidden />
            Dara also edited this item
          </p>
          <p className="mt-1.5 font-medium">{days[1]!.stops[1]!.title}</p>
          <div className="mt-2 flex gap-2">
            <span className="rounded-sm border border-border-strong px-2 py-1">Keep mine</span>
            <span className="rounded-sm bg-primary px-2 py-1 text-primary-fg">Use theirs</span>
          </div>
        </div>
      );
    case 'voting': {
      const total = poll.options.reduce((a, o) => a + o.votes, 0);
      return (
        <div className={card}>
          <p className="font-medium">{poll.question}</p>
          {poll.options.slice(0, 2).map((o) => (
            <div key={o.id} className="mt-2">
              <div className="flex justify-between text-text-muted">
                <span>{o.label}</span>
                <span className="tabular-nums">{o.votes}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-sm bg-bg-subtle">
                <div
                  className="h-full rounded-sm bg-primary"
                  style={{ width: `${(o.votes / total) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      );
    }
    case 'money':
      return (
        <div className={card}>
          <p className="text-text-muted">Suggested transfer</p>
          <p className="mt-1 flex items-center justify-between font-medium">
            {budget.transfers[0]!.from} → {budget.transfers[0]!.to}
            <span className="tabular-nums">{formatMoney(budget.transfers[0]!.amountMinor)}</span>
          </p>
          <p className="mt-2 inline-flex items-center gap-1 text-success">
            <Check className="size-4" strokeWidth={1.75} aria-hidden /> Ana confirmed
          </p>
        </div>
      );
    case 'map':
      return (
        <div className={card}>
          <p className="flex items-center gap-1.5 font-medium">
            <MapPin className="size-4 text-primary" strokeWidth={1.75} aria-hidden />
            Lago di Braies
          </p>
          <p className="mt-1 text-text-muted">Day 3 · stop 1 · 07:30</p>
          <div className="mt-2 flex gap-1.5">
            <Badge tone="filled">Confirmed</Badge>
            <Badge tone="outline">Sightseeing</Badge>
          </div>
        </div>
      );
    case 'final':
      return (
        <div className={card}>
          <p className="flex items-center gap-1.5 font-medium">
            <FileText className="size-4 text-primary" strokeWidth={1.75} aria-hidden />
            Dolomites — final itinerary
          </p>
          <ul className="mt-2 space-y-1 text-text-muted">
            {days.map((d) => (
              <li key={d.label} className="flex justify-between">
                <span>
                  {d.label} · {d.date}
                </span>
                <span className="tabular-nums">
                  {d.stops.filter((s) => s.status === 'planned').length} stops
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    default:
      return null;
  }
}
