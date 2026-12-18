import { ArrowDown, Clock } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatars, PreviewLabel } from './Avatars';
import { days, img, sampleTrip } from './content';
import { useStartHref } from './LandingNav';
import { Reveal } from './Reveal';

function TodayCard() {
  const day = days[0]!;
  return (
    <div className="w-full rounded-lg border border-border bg-surface p-4 shadow-pop">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium">
            {sampleTrip.name} · {day.label}
          </p>
          <p className="text-[12px] text-text-muted tabular-nums">{day.date} Sep</p>
        </div>
        <Avatars size="sm" />
      </div>
      <ol className="mt-3 flex flex-col">
        {day.stops.map((s, i) => (
          <li
            key={s.id}
            className="flex items-center gap-3 border-t border-border py-2 text-[13px]"
          >
            <span
              className="grid size-5 place-items-center rounded-full bg-primary text-[10px] text-primary-fg"
              aria-hidden
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 truncate">{s.title}</span>
            {s.status === 'proposed' ? (
              <Badge tone="accent">Proposed</Badge>
            ) : (
              <span className="inline-flex items-center gap-1 text-text-muted tabular-nums">
                <Clock className="size-3" strokeWidth={1.75} aria-hidden />
                {s.time}
              </span>
            )}
          </li>
        ))}
      </ol>
      <PreviewLabel className="mt-2 inline-block" />
    </div>
  );
}

export function Hero() {
  const start = useStartHref();
  const photo = img('hero-group');
  return (
    <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 pt-10 pb-20 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-16 lg:pb-28">
      <div>
        <Reveal as="p" className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">
          Group trip planning
        </Reveal>
        <Reveal
          as="h1"
          delay={80}
          className="mt-5 font-serif text-[44px] leading-[1.04] font-medium tracking-[-0.02em] text-balance sm:text-[60px] lg:text-[72px]"
        >
          Good trips are better when planned{' '}
          <em className="font-normal text-primary italic">together.</em>
        </Reveal>
        <Reveal
          as="p"
          delay={160}
          className="mt-6 max-w-[480px] text-[18px] leading-7 text-text-muted"
        >
          Bring your friends, ideas, budgets and plans into one shared trip workspace.
        </Reveal>
        <Reveal delay={240} className="mt-9 flex flex-wrap items-center gap-3">
          <Button asChild className="h-12 px-6 text-[16px] md:h-12">
            <Link {...start}>Start planning</Link>
          </Button>
          <Button asChild variant="ghost" className="h-12 px-4 text-[16px] md:h-12">
            <a href="#how">
              Explore how it works
              <ArrowDown className="size-4" strokeWidth={1.75} aria-hidden />
            </a>
          </Button>
        </Reveal>
        <Reveal as="p" delay={320} className="mt-8 text-[13px] text-text-faint">
          Invite your group with one link · Works in any browser
        </Reveal>
      </div>

      <Reveal delay={120} className="relative">
        <figure className="overflow-hidden rounded-lg">
          <img
            src={photo.src}
            srcSet={photo.srcSet}
            sizes="(min-width: 1024px) 560px, 100vw"
            alt="Four friends with backpacks laughing together on a mountain trail in the Dolomites"
            fetchPriority="high"
            decoding="async"
            width={1600}
            height={1067}
            className="aspect-[4/5] w-full object-cover object-[60%_center] sm:aspect-[5/4] lg:aspect-[4/5]"
          />
        </figure>
        <div className="relative z-10 mx-4 -mt-24 sm:absolute sm:bottom-8 sm:-left-8 sm:mx-0 sm:mt-0 sm:w-[320px]">
          <Reveal delay={380}>
            <TodayCard />
          </Reveal>
        </div>
      </Reveal>
    </section>
  );
}
