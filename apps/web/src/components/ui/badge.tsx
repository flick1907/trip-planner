import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Rectangular, sm radius (DESIGN_SYSTEM §Badges).
const tones = {
  soft: 'bg-primary-soft text-text',
  outline: 'border border-primary text-primary',
  filled: 'bg-primary text-primary-fg',
  accent: 'bg-accent-soft text-text',
  muted: 'bg-bg-subtle text-text-muted line-through',
};

export function Badge({
  tone = 'soft',
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[12px] font-medium',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
