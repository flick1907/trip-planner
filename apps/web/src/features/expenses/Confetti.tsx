import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['#c98b5e', '#5f7d6b', '#f3d7c2', '#4b6a88', '#e8b04a'];

/** A one-shot burst (remount with a new `key` to replay). Purely decorative. */
export function Confetti({ count = 28 }: { count?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {Array.from({ length: count }, (_, i) => {
        // Deterministic spread (no Math.random → stable across renders).
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
        const dist = 60 + ((i * 37) % 70);
        return (
          <motion.span
            key={i}
            className="absolute top-1/2 left-1/2 block rounded-[2px]"
            style={{
              width: 6 + (i % 3) * 2,
              height: 4 + (i % 2) * 4,
              background: COLORS[i % COLORS.length],
            }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
            animate={{
              x: Math.cos(angle) * dist,
              y: Math.sin(angle) * dist + 40,
              opacity: 0,
              rotate: (i % 2 ? 1 : -1) * (180 + i * 12),
              scale: 1,
            }}
            transition={{ duration: 1.1 + (i % 5) * 0.08, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
    </span>
  );
}
