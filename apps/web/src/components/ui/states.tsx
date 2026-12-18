import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { Button } from './button';

export const Skeleton = ({ className = 'h-16' }: { className?: string }) => (
  <div className={`animate-pulse rounded-md bg-bg-subtle ${className}`} aria-hidden />
);

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} />
      ))}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof ApiError ? error.message : 'Something went wrong';
  return (
    <div role="alert" className="rounded-md border border-border bg-surface p-4">
      <p className="text-danger">{msg}</p>
      {retry && (
        <Button variant="secondary" className="mt-3" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-[680px] py-16 text-center">
      <h1>{title}</h1>
      <p className="mt-2 text-text-muted">{body}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </section>
  );
}
