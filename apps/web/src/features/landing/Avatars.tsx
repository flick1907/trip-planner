import { sampleTrip } from './content';

const tones = [
  'bg-primary-soft',
  'bg-accent-soft',
  'bg-bg-subtle',
  'bg-primary-soft',
  'bg-accent-soft',
];

export function Avatars({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const s = size === 'sm' ? 'size-7 text-[10px]' : 'size-8 text-[11px]';
  const shown = size === 'sm' ? sampleTrip.members.slice(0, 3) : sampleTrip.members;
  const extra = sampleTrip.members.length - shown.length;
  return (
    <ul className="flex -space-x-2" aria-label={`${sampleTrip.members.length} members`}>
      {shown.map((m, i) => (
        <li
          key={m.initials}
          title={m.name}
          className={`grid place-items-center rounded-full border-2 border-surface font-medium text-text ${s} ${tones[i]}`}
        >
          <span aria-hidden>{m.initials}</span>
          <span className="sr-only">{m.name}</span>
        </li>
      ))}
      {extra > 0 && (
        <li
          className={`grid place-items-center rounded-full border-2 border-surface bg-surface font-medium text-text-muted ${s}`}
          aria-hidden
        >
          +{extra}
        </li>
      )}
    </ul>
  );
}

export const PreviewLabel = ({ className = '' }: { className?: string }) => (
  <span
    className={`rounded-sm border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium tracking-[0.04em] text-text-muted uppercase ${className}`}
  >
    Preview · sample data
  </span>
);
