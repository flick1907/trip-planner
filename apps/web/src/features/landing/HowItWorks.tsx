import { steps } from './content';
import { Reveal } from './Reveal';

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="border-y border-border bg-surface">
      <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 lg:py-28">
        <Reveal as="p" className="text-[12px] font-medium tracking-[0.14em] text-primary uppercase">
          How it works
        </Reveal>
        <Reveal
          as="h2"
          delay={60}
          id="how-title"
          className="mt-4 max-w-[560px] font-serif text-[34px] leading-[1.15] font-medium tracking-[-0.01em] md:text-[44px]"
        >
          From “we should go somewhere” to a plan in three steps.
        </Reveal>
        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((s, i) => (
            <Reveal
              as="li"
              key={s.title}
              delay={120 + i * 110}
              className="border-t border-text pt-6"
            >
              <span className="font-serif text-[15px] text-primary tabular-nums" aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-3 text-[20px] leading-7 font-semibold">{s.title}</h3>
              <p className="mt-2 text-text-muted">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
