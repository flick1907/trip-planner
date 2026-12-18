import { Check } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { poll } from '../content';

/** Local-only voting demo: picking an option moves "your" vote; nothing is sent anywhere. */
export function PollPanel() {
  const [mine, setMine] = useState<string | null>(null);
  const total = poll.options.reduce((a, o) => a + o.votes, 0) + (mine ? 1 : 0);
  return (
    <fieldset>
      <legend className="font-medium">{poll.question}</legend>
      <p className="mt-0.5 text-[13px] text-text-muted">
        Closes Thursday · results visible to everyone
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {poll.options.map((o) => {
          const votes = o.votes + (mine === o.id ? 1 : 0);
          const pct = Math.round((votes / total) * 100);
          const chosen = mine === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                'relative flex cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-md border px-3 py-3 transition-colors',
                chosen ? 'border-primary' : 'border-border hover:bg-bg-subtle',
              )}
            >
              <span
                className="absolute inset-y-0 left-0 bg-primary-soft transition-[width] duration-300 ease-out"
                style={{ width: `${pct}%` }}
                aria-hidden
              />
              <span className="relative flex items-center gap-2">
                <input
                  type="radio"
                  name="preview-poll"
                  className="sr-only"
                  checked={chosen}
                  onChange={() => setMine(o.id)}
                />
                <span
                  className={cn(
                    'grid size-4 place-items-center rounded-full border',
                    chosen
                      ? 'border-primary bg-primary text-primary-fg'
                      : 'border-border-strong bg-surface',
                  )}
                  aria-hidden
                >
                  {chosen && <Check className="size-3" strokeWidth={2.5} />}
                </span>
                {o.label}
              </span>
              <span className="relative text-[13px] text-text-muted tabular-nums">
                {votes} · {pct}%
              </span>
            </label>
          );
        })}
      </div>
      <p className="mt-3 text-[13px] text-text-muted">
        {mine
          ? 'Vote recorded in this preview. You can change it until the poll closes.'
          : 'Pick an option to try it.'}
      </p>
    </fieldset>
  );
}
