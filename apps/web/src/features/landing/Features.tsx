import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { features, img } from './content';
import { FeatureVignette } from './FeatureVignette';
import { Reveal } from './Reveal';

export function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 lg:py-28"
    >
      <Reveal as="p" className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">
        Features
      </Reveal>
      <Reveal
        as="h2"
        delay={60}
        id="features-title"
        className="mt-4 max-w-[620px] font-serif text-[34px] leading-[1.15] font-medium tracking-[-0.01em] md:text-[44px]"
      >
        Everything the group needs, nothing it doesn’t.
      </Reveal>

      <div className="mt-16 flex flex-col gap-24 lg:gap-32">
        {features.map((f, i) => {
          const photo = img(f.image);
          const flip = i % 2 === 1;
          return (
            <article
              key={f.id}
              aria-labelledby={`f-${f.id}`}
              className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20"
            >
              <Reveal className={cn('group relative', flip && 'lg:order-2')}>
                <div className="overflow-hidden rounded-lg">
                  <img
                    src={photo.src}
                    srcSet={photo.srcSet}
                    sizes="(min-width: 1024px) 560px, 100vw"
                    alt={f.alt}
                    loading="lazy"
                    decoding="async"
                    width={1600}
                    height={1067}
                    className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                </div>
                <div
                  className={cn('absolute -bottom-6 hidden sm:block', flip ? 'right-6' : 'left-6')}
                >
                  <FeatureVignette id={f.id} />
                </div>
              </Reveal>
              <Reveal delay={120} className={cn(flip && 'lg:order-1')}>
                <p className="text-[13px] font-medium text-primary">{f.eyebrow}</p>
                <h3
                  id={`f-${f.id}`}
                  className="mt-3 font-serif text-[30px] leading-[1.15] font-medium tracking-[-0.01em] md:text-[36px]"
                >
                  {f.title}
                </h3>
                <p className="mt-4 max-w-[480px] text-[16px] leading-7 text-text-muted">{f.body}</p>
                <ul className="mt-6 flex flex-col gap-2.5">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5">
                      <Check
                        className="mt-1 size-4 shrink-0 text-primary"
                        strokeWidth={2}
                        aria-hidden
                      />
                      {p}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </article>
          );
        })}
      </div>
    </section>
  );
}
