import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { useRef, useState } from 'react';
import { img } from './content';

/** Product stages, each paired with a photo. Copy describes features; photos are illustrative. */
const stops = [
  {
    image: 'mountain-dusk',
    kicker: '01 · Discover',
    title: 'Find places that fit your dates',
    body: 'Season, weather and crowd signals rank places for when you can actually go.',
  },
  {
    image: 'city-venice',
    kicker: '02 · Discuss',
    title: 'Shortlist together',
    body: 'Everyone suggests, comments and pins ideas on one shared map.',
  },
  {
    image: 'road-trip',
    kicker: '03 · Decide',
    title: 'Vote, then commit',
    body: 'Polls with deadlines turn “maybe” into a recorded decision.',
  },
  {
    image: 'planning-map',
    kicker: '04 · Plan',
    title: 'Shape every day',
    body: 'Drag stops into a timeline. The AI planner suggests what fits.',
  },
  {
    image: 'coast-beach',
    kicker: '05 · Go',
    title: 'Leave with one plan',
    body: 'A clean day-by-day itinerary the whole group trusts.',
  },
];

// Where each card starts (scattered, off-axis) and where it lands in the fanned deck.
const from = [
  { x: -520, y: -260, r: -24 },
  { x: 560, y: -220, r: 20 },
  { x: -600, y: 260, r: 16 },
  { x: 620, y: 300, r: -18 },
  { x: 0, y: 520, r: 8 },
];
const to = [
  { x: -260, y: 18, r: -9 },
  { x: -130, y: -6, r: -4.5 },
  { x: 0, y: -14, r: 0 },
  { x: 130, y: -6, r: 4.5 },
  { x: 260, y: 18, r: 9 },
];

function Card({ i, p }: { i: number; p: MotionValue<number> }) {
  const a = i / stops.length;
  const b = a + 0.16;
  const x = useTransform(p, [a, b], [from[i]!.x, to[i]!.x]);
  const y = useTransform(p, [a, b], [from[i]!.y, to[i]!.y]);
  const rotate = useTransform(p, [a, b], [from[i]!.r, to[i]!.r]);
  const opacity = useTransform(p, [a - 0.02, a + 0.05], [0, 1]);
  const scale = useTransform(p, [a, b, 0.92, 1], [1.25, 1, 1, 0.96]);
  const s = stops[i]!;
  return (
    <motion.figure
      style={{ x, y, rotate, opacity, scale, zIndex: i }}
      className="absolute top-1/2 left-1/2 -mt-[150px] -ml-[110px] h-[300px] w-[220px] overflow-hidden rounded-2xl border-[6px] border-white bg-white shadow-lift"
    >
      <img
        {...img(s.image)}
        sizes="220px"
        alt=""
        className="h-[230px] w-full object-cover"
        loading="lazy"
        decoding="async"
      />
      <figcaption className="px-1 pt-2">
        <span className="block text-[10px] font-semibold tracking-[0.14em] text-primary uppercase">
          {s.kicker}
        </span>
        <span className="block truncate font-serif text-[14px] text-text">{s.title}</span>
      </figcaption>
    </motion.figure>
  );
}

export function Journey() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const p = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.4 });
  const route = useTransform(p, [0.05, 0.95], [0, 1]);
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (v) =>
    setActive(Math.min(stops.length - 1, Math.floor(v * stops.length))),
  );

  if (reduce)
    return (
      <section
        aria-labelledby="journey-title"
        className="mx-auto max-w-[1200px] px-5 py-20 md:px-8"
      >
        <h2 id="journey-title" className="font-serif text-[34px] md:text-[44px]">
          The journey, start to finish
        </h2>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {stops.map((s) => (
            <li
              key={s.kicker}
              className="overflow-hidden rounded-2xl border border-border bg-surface"
            >
              <img
                {...img(s.image)}
                sizes="240px"
                alt=""
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-4">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
                  {s.kicker}
                </p>
                <h3 className="mt-1 font-semibold">{s.title}</h3>
                <p className="mt-1 text-[14px] text-text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    );

  return (
    <section
      ref={ref}
      aria-labelledby="journey-title"
      className="rv-grain h-[420vh] bg-ink text-white"
    >
      <div className="sticky top-0 flex h-screen flex-col overflow-hidden">
        <div className="mx-auto w-full max-w-[1200px] px-5 pt-20 md:px-8">
          <p className="text-[12px] font-medium tracking-[0.14em] text-[#f3d7c2] uppercase">
            The journey
          </p>
          <h2
            id="journey-title"
            className="mt-3 max-w-[620px] font-serif text-[32px] leading-[1.12] md:text-[48px]"
          >
            Every trip comes together one card at a time.
          </h2>
        </div>

        {/* SVG route that draws itself as you scroll, behind the deck */}
        <svg
          viewBox="0 0 1200 400"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 top-[38%] h-[40%] w-full opacity-60"
          aria-hidden
        >
          <motion.path
            d="M -20 300 C 200 120, 360 360, 560 200 S 900 60, 1220 180"
            fill="none"
            stroke="#c98b5e"
            strokeWidth="2.5"
            strokeDasharray="1 0"
            style={{ pathLength: route }}
          />
        </svg>

        <div className="relative flex-1 scale-[0.62] sm:scale-[0.8] lg:scale-100">
          {stops.map((s, i) => (
            <Card key={s.kicker} i={i} p={p} />
          ))}
        </div>

        <div className="mx-auto grid w-full max-w-[1200px] gap-4 px-5 pb-10 md:grid-cols-[1fr_auto] md:items-end md:px-8">
          <div className="min-h-[92px]" aria-live="polite">
            <motion.div
              key={active}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="text-[12px] font-semibold tracking-[0.14em] text-[#f3d7c2] uppercase">
                {stops[active]!.kicker}
              </p>
              <h3 className="mt-1 font-serif text-[24px] md:text-[28px]">{stops[active]!.title}</h3>
              <p className="mt-1 max-w-[480px] text-white/70">{stops[active]!.body}</p>
            </motion.div>
          </div>
          <ol className="flex gap-2" aria-hidden>
            {stops.map((s, i) => (
              <li key={s.kicker} className="h-1 w-10 overflow-hidden rounded-full bg-white/15">
                <motion.span
                  className="block h-full bg-[#f3d7c2]"
                  animate={{ width: i <= active ? '100%' : '0%' }}
                  transition={{ duration: 0.4 }}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
