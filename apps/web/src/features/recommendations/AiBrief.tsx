import type { RecommendationBrief } from '@rendezvous/shared';
import { Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { Shimmer, WordReveal, ease } from '@/components/motion';

/** Dark editorial card for the Gemini brief. Labelled as AI-written; facts come from the computed list. */
export function AiBrief({
  brief,
  loading,
  names,
}: {
  brief: RecommendationBrief | null | undefined;
  loading: boolean;
  names: Map<string, string>;
}) {
  if (!loading && !brief) return null;
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: ease.out }}
      aria-label="AI travel brief"
      className="rv-grain relative overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-lift sm:p-8"
    >
      <motion.div
        aria-hidden
        className="absolute -top-32 -right-24 size-80 rounded-full bg-[#c98b5e] opacity-30 blur-3xl"
        animate={{ scale: [1, 1.15, 1], opacity: [0.25, 0.4, 0.25] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden
        className="absolute -bottom-32 -left-24 size-80 rounded-full bg-[#5f7d6b] opacity-30 blur-3xl"
        animate={{ scale: [1.1, 1, 1.1] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <p className="relative inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-[0.08em] uppercase">
        <Sparkles className="size-3.5 text-[#f3d7c2]" aria-hidden /> AI brief · Gemini
      </p>
      {loading || !brief ? (
        <div className="relative mt-5 space-y-3">
          <Shimmer className="h-8 w-2/3 opacity-20" />
          <Shimmer className="h-4 w-full opacity-15" />
          <Shimmer className="h-4 w-5/6 opacity-15" />
        </div>
      ) : (
        <div className="relative">
          <h2 className="mt-4 font-serif text-[28px] leading-tight sm:text-[34px]">
            <WordReveal text={brief.headline} />
          </h2>
          <p className="mt-3 max-w-[680px] text-[15px] leading-relaxed text-white/80">
            <WordReveal text={brief.summary} delay={0.3} step={0.012} />
          </p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {brief.picks.map((p, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 + i * 0.08, duration: 0.4, ease: ease.out }}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3"
              >
                <p className="font-semibold">{names.get(p.id) ?? p.id}</p>
                <p className="text-[13px] text-white/75">{p.why}</p>
              </motion.li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-white/50">
            Written by AI from the calculated data below. Not a booking or price quote.
          </p>
        </div>
      )}
    </motion.section>
  );
}
