import { motion } from 'motion/react';
import { useId } from 'react';
import { ease } from './motion';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (m: number) => MONTHS[(m + 12) % 12]!;

/** Half-ring gauge that sweeps in. `value` 0..1. */
export function Gauge({
  value,
  color,
  label,
  big,
  sub,
  delay = 0,
}: {
  value: number;
  color: string;
  label: string;
  big: string;
  sub?: string;
  delay?: number;
}) {
  const r = 34;
  const len = Math.PI * r;
  return (
    <figure
      className="flex flex-col items-center text-center"
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${big}${sub ? `, ${sub}` : ''}`}
    >
      <svg viewBox="0 0 84 48" className="w-full max-w-[120px] overflow-visible" aria-hidden>
        <path
          d={`M8 44 A${r} ${r} 0 0 1 76 44`}
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          className="opacity-15"
        />
        <motion.path
          d={`M8 44 A${r} ${r} 0 0 1 76 44`}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={len}
          initial={{ strokeDashoffset: len }}
          animate={{ strokeDashoffset: len * (1 - Math.max(0.03, Math.min(1, value))) }}
          transition={{ delay: 0.2 + delay, duration: 1.1, ease: ease.out }}
        />
      </svg>
      <motion.span
        className="-mt-5 font-serif text-[19px] leading-none tabular-nums"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 + delay }}
      >
        {big}
      </motion.span>
      <figcaption className="mt-1.5 text-[11px] tracking-[0.08em] uppercase opacity-60">
        {label}
      </figcaption>
      {sub && <span className="text-[11px] opacity-50">{sub}</span>}
    </figure>
  );
}

/**
 * Area chart of relative demand (1 = normal). Highlighted months get a band and a pulsing marker.
 * `points` labels are shown at the ends and under highlights.
 */
export function DemandChart({
  points,
  highlight,
  tone = '#f3d7c2',
  height = 70,
  caption,
}: {
  points: { label: string; value: number }[];
  highlight: (i: number) => boolean;
  tone?: string;
  height?: number;
  caption?: string;
}) {
  const id = useId();
  if (points.length < 3) return null;
  const w = 300;
  const h = height;
  const max = Math.max(...points.map((p) => p.value), 1.3);
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => h - (v / max) * (h - 10) - 4;
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(' ');
  const hi = points.map((_, i) => i).filter(highlight);
  const step = w / (points.length - 1);
  return (
    <figure>
      {caption && (
        <figcaption className="mb-1 text-[11px] tracking-[0.08em] uppercase opacity-60">
          {caption}
        </figcaption>
      )}
      <svg
        viewBox={`0 0 ${w} ${h + 14}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={`${caption ?? 'Demand'}: ${points.map((p) => `${p.label} ${p.value}×`).join(', ')}`}
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={tone} stopOpacity="0.45" />
            <stop offset="100%" stopColor={tone} stopOpacity="0" />
          </linearGradient>
        </defs>
        {hi.map((i) => (
          <motion.rect
            key={i}
            x={x(i) - step / 2}
            width={step}
            y={0}
            height={h}
            rx={4}
            fill={tone}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.12 }}
            transition={{ delay: 0.9 }}
          />
        ))}
        <line
          x1={0}
          x2={w}
          y1={y(1)}
          y2={y(1)}
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeDasharray="3 4"
        />
        <motion.path
          d={`${line} L${w},${h} L0,${h} Z`}
          fill={`url(#${id})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.8 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke={tone}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.3, ease: ease.out }}
        />
        {hi.map((i) => (
          <g key={`m${i}`}>
            <motion.circle
              cx={x(i)}
              cy={y(points[i]!.value)}
              r={7}
              fill={tone}
              initial={{ opacity: 0.5, scale: 0.6 }}
              animate={{ opacity: 0, scale: 2 }}
              transition={{ duration: 1.8, repeat: Infinity, delay: 1.2 }}
              style={{ transformOrigin: `${x(i)}px ${y(points[i]!.value)}px` }}
            />
            <circle cx={x(i)} cy={y(points[i]!.value)} r={3.5} fill={tone} />
            <text
              x={x(i)}
              y={h + 12}
              textAnchor="middle"
              fontSize="9"
              fill="currentColor"
              opacity="0.8"
            >
              {points[i]!.label}
            </text>
          </g>
        ))}
        {!highlight(0) && !highlight(1) && (
          <text x={0} y={h + 12} fontSize="9" fill="currentColor" opacity="0.45">
            {points[0]!.label}
          </text>
        )}
        {!highlight(points.length - 1) && !highlight(points.length - 2) && (
          <text x={w} y={h + 12} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.45">
            {points.at(-1)!.label}
          </text>
        )}
      </svg>
    </figure>
  );
}
