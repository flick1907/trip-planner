import { Closing, Footer } from '@/features/landing/Closing';
import { Features } from '@/features/landing/Features';
import { Hero } from '@/features/landing/Hero';
import { HowItWorks } from '@/features/landing/HowItWorks';
import { Journey } from '@/features/landing/Journey';
import { LandingNav } from '@/features/landing/LandingNav';
import { ProductPreview } from '@/features/landing/ProductPreview';
import { Reveal } from '@/features/landing/Reveal';

export function Landing() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <LandingNav />
      <main id="main">
        <Hero />
        <Journey />
        <section
          id="product"
          aria-labelledby="product-title"
          className="mx-auto max-w-[1200px] px-5 pb-20 md:px-8 lg:pb-28"
        >
          <div className="mb-10 grid gap-4 lg:grid-cols-[1fr_1fr] lg:items-end">
            <Reveal
              as="h2"
              id="product-title"
              className="font-serif text-[34px] leading-[1.15] font-medium tracking-[-0.01em] md:text-[44px]"
            >
              One workspace for the whole trip.
            </Reveal>
            <Reveal as="p" delay={80} className="max-w-[460px] text-text-muted lg:justify-self-end">
              The itinerary, the map, the decisions and the money live side by side, so everyone
              sees the same plan. Try it — this preview is interactive.
            </Reveal>
          </div>
          <Reveal delay={120}>
            <ProductPreview />
          </Reveal>
        </section>
        <HowItWorks />
        <Features />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
