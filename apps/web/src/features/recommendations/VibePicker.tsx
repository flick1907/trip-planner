import { recommendationVibe, type RecommendationVibe } from '@rendezvous/shared';
import {
  Building2,
  Flame,
  Leaf,
  Mountain,
  MountainSnow,
  PawPrint,
  Sparkles,
  Sun,
  Tent,
  UtensilsCrossed,
  Waves,
} from 'lucide-react';
import { motion } from 'motion/react';
import { spring } from '@/components/motion';
import { cn } from '@/lib/utils';

export const VIBE_META: Record<RecommendationVibe, { label: string; icon: typeof Waves }> = {
  beach: { label: 'Beaches', icon: Waves },
  mountains: { label: 'Mountains', icon: Mountain },
  snow: { label: 'Snow', icon: MountainSnow },
  heritage: { label: 'Heritage', icon: Building2 },
  spiritual: { label: 'Spiritual', icon: Flame },
  nature: { label: 'Nature', icon: Leaf },
  wildlife: { label: 'Wildlife', icon: PawPrint },
  adventure: { label: 'Adventure', icon: Tent },
  desert: { label: 'Desert', icon: Sun },
  food: { label: 'Food', icon: UtensilsCrossed },
  nightlife: { label: 'Nightlife', icon: Sparkles },
};

/** Multi-select chips; selected chips fill with a springy background. */
export function VibePicker({
  value,
  onChange,
  tone = 'light',
}: {
  value: RecommendationVibe[];
  onChange: (v: RecommendationVibe[]) => void;
  tone?: 'light' | 'dark';
}) {
  return (
    <div role="group" aria-label="Travel style" className="flex flex-wrap gap-2">
      {recommendationVibe.options.map((v) => {
        const on = value.includes(v);
        const { label, icon: Icon } = VIBE_META[v];
        return (
          <motion.button
            key={v}
            type="button"
            aria-pressed={on}
            whileTap={{ scale: 0.94 }}
            onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v].slice(-5))}
            className={cn(
              'relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-full border px-3.5 text-[13px] font-medium transition-colors',
              tone === 'dark'
                ? on
                  ? 'border-transparent text-ink'
                  : 'border-white/20 text-white/85 hover:border-white/50'
                : on
                  ? 'border-transparent text-primary-fg'
                  : 'border-border-strong bg-surface text-text hover:border-primary',
            )}
          >
            {on && (
              <motion.span
                layoutId={`vibe-fill-${v}`}
                className={cn('absolute inset-0', tone === 'dark' ? 'bg-white' : 'bg-primary')}
                transition={spring.snappy}
              />
            )}
            <Icon className="relative size-4" strokeWidth={1.75} aria-hidden />
            <span className="relative">{label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
