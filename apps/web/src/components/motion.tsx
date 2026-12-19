import {
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type HTMLMotionProps,
  type Variants,
} from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Motion vocabulary (DESIGN_SYSTEM §Motion, D-025). One set of curves and springs so every screen moves
 * the same way: `out` for entrances, `soft` spring for layout, `snappy` spring for taps and pins.
 */
export const ease = { out: [0.22, 1, 0.36, 1], inOut: [0.65, 0, 0.35, 1] } as const;
export const spring = {
  soft: { type: 'spring', stiffness: 260, damping: 30 },
  snappy: { type: 'spring', stiffness: 520, damping: 30 },
  bouncy: { type: 'spring', stiffness: 380, damping: 16 },
} as const;

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18, filter: 'blur(6px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.6, ease: ease.out } },
};
export const stagger = (gap = 0.07, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
});

/** Children with `variants={fadeUp}` reveal in sequence when scrolled into view. */
export function Stagger({
  children,
  className,
  gap,
  delay,
  as = 'div',
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
  delay?: number;
  as?: 'div' | 'ul' | 'ol' | 'section';
}) {
  const M = motion[as] as typeof motion.div;
  return (
    <M
      variants={stagger(gap, delay)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-60px' }}
      className={className}
    >
      {children}
    </M>
  );
}

/** Card that tilts toward the pointer with a moving highlight (Aceternity "3D card" pattern). */
export function TiltCard({
  children,
  className,
  max = 7,
  glare = true,
  ...rest
}: Omit<HTMLMotionProps<'div'>, 'children'> & {
  children?: ReactNode;
  max?: number;
  glare?: boolean;
}) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rx = useSpring(useTransform(y, [0, 1], [max, -max]), spring.soft);
  const ry = useSpring(useTransform(x, [0, 1], [-max, max]), spring.soft);
  const gx = useTransform(x, (v) => `${v * 100}%`);
  const gy = useTransform(y, (v) => `${v * 100}%`);
  const light = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgba(255,255,255,0.22), transparent 45%)`;
  return (
    <motion.div
      {...rest}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width);
        y.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        x.set(0.5);
        y.set(0.5);
      }}
      style={{
        rotateX: reduce ? 0 : rx,
        rotateY: reduce ? 0 : ry,
        transformPerspective: 1000,
        ...rest.style,
      }}
      className={cn('relative will-change-transform', className)}
    >
      {children}
      {glare && !reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
          style={{ background: light }}
        />
      )}
    </motion.div>
  );
}

/** Wrapper that drifts toward the cursor (magnetic CTA). */
export function Magnetic({
  children,
  strength = 0.25,
  className,
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const x = useSpring(0, spring.snappy);
  const y = useSpring(0, spring.snappy);
  return (
    <motion.div
      className={cn('inline-block', className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/** Counts up to `value` when visible (Magic UI "number ticker"). */
export function NumberTicker({
  value,
  format = (n) => String(Math.round(n)),
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (!inView || reduce) return;
    const c = animate(0, value, { duration: 1.1, ease: ease.out, onUpdate: setShown });
    return () => c.stop();
  }, [inView, value, reduce]);
  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {format(reduce ? value : shown)}
    </span>
  );
}

/** Words fade/blur in one after another — for headlines and AI answers. */
export function WordReveal({
  text,
  className,
  delay = 0,
  step = 0.035,
}: {
  text: string;
  className?: string;
  delay?: number;
  step?: number;
}) {
  const words = text.split(/(\s+)/);
  return (
    <motion.span
      className={className}
      initial="hidden"
      animate="show"
      variants={stagger(step, delay)}
      aria-label={text}
    >
      {words.map((w, i) =>
        /\s+/.test(w) ? (
          w
        ) : (
          <motion.span
            key={i}
            aria-hidden
            className="inline-block"
            variants={{
              hidden: { opacity: 0, y: 6, filter: 'blur(4px)' },
              show: {
                opacity: 1,
                y: 0,
                filter: 'blur(0px)',
                transition: { duration: 0.35, ease: ease.out },
              },
            }}
          >
            {w}
          </motion.span>
        ),
      )}
    </motion.span>
  );
}

export function TypingDots({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1', className)}
      role="status"
      aria-label="Thinking"
    >
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-1.5 rounded-full bg-current"
          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
        />
      ))}
    </span>
  );
}

/** Circular score (0–100) that draws itself. */
export function ScoreRing({
  value,
  size = 44,
  label,
  className,
  tone = 'var(--primary)',
}: {
  value: number;
  size?: number;
  label?: string;
  className?: string;
  tone?: string;
}) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <span
      className={cn('relative inline-grid place-items-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `Score ${value} of 100`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="3.5"
          stroke="currentColor"
          className="opacity-20"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          stroke={tone}
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          whileInView={{ strokeDashoffset: c * (1 - value / 100) }}
          viewport={{ once: true }}
          transition={{ duration: 1.1, ease: ease.out }}
        />
      </svg>
      <span className="text-[12px] font-semibold tabular-nums">{value}</span>
    </span>
  );
}

/** Image that drifts slower than the page and settles from a slight zoom (parallax). */
export function ParallaxImage({
  src,
  alt,
  className,
  strength = 40,
}: {
  src: string;
  alt: string;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const y = useMotionValue(0);
  useEffect(() => {
    if (reduce) return;
    const onScroll = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const p = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight; // -1..1 across viewport
      y.set(-p * strength);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reduce, strength, y]);
  return (
    <div ref={ref} className={cn('overflow-hidden', className)}>
      <motion.img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={{ y }}
        initial={{ scale: 1.15 }}
        whileInView={{ scale: 1.08 }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease: ease.out }}
        className="h-[calc(100%+80px)] w-full -translate-y-10 object-cover"
      />
    </div>
  );
}

/** Shimmering placeholder block. */
export const Shimmer = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('rv-shimmer rounded-lg', className)} />
);
