import { AlertCircle } from 'lucide-react';
import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

type Props = ComponentProps<'input'> & { label: string; error?: string; hint?: string };

/** Label above, hint/error below, wired with aria-describedby (DESIGN_SYSTEM §Form controls). */
export function Field({ label, error, hint, className, ...input }: Props) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? msgId : undefined}
        className={cn(
          'h-10 rounded-sm border border-border-strong bg-surface px-3 text-text placeholder:text-text-faint',
          error && 'border-danger',
          className,
        )}
        {...input}
      />
      {error ? (
        <p id={msgId} className="flex items-center gap-1 text-[13px] text-danger">
          <AlertCircle className="size-4" strokeWidth={1.75} aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-[13px] text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
