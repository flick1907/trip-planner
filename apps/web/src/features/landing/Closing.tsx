import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { img, nav } from './content';
import { useStartHref, Wordmark } from './LandingNav';
import { Reveal } from './Reveal';

export function Closing() {
  const start = useStartHref();
  const photo = img('mountain-dusk');
  return (
    <section aria-labelledby="closing-title" className="px-3 pb-3 md:px-5 md:pb-5">
      <div className="relative isolate overflow-hidden rounded-lg">
        <img
          src={photo.src}
          srcSet={photo.srcSet}
          sizes="100vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        {/* Charcoal scrim for text contrast (token colour, not a decorative gradient). */}
        <div className="absolute inset-0 -z-10 bg-text/55" aria-hidden />
        <div className="mx-auto flex max-w-[1200px] flex-col items-start px-6 py-24 md:px-12 md:py-36">
          <Reveal
            as="h2"
            id="closing-title"
            className="max-w-[640px] font-serif text-[40px] leading-[1.08] font-medium tracking-[-0.02em] text-surface md:text-[60px]"
          >
            Your next group trip starts here.
          </Reveal>
          <Reveal delay={120} className="mt-8">
            <Button
              asChild
              variant="secondary"
              className="h-12 border-surface px-6 text-[16px] md:h-12"
            >
              <Link {...start}>Create a trip</Link>
            </Button>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-8">
      <Wordmark className="text-[15px]" />
      <nav aria-label="Footer">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-text-muted">
          {nav.map((n) => (
            <li key={n.href}>
              <a href={n.href} className="hover:text-text">
                {n.label}
              </a>
            </li>
          ))}
          <li>
            <Link to="/login" className="hover:text-text">
              Log in
            </Link>
          </li>
        </ul>
      </nav>
      <p className="text-[12px] text-text-faint">Photos from Unsplash. Previews use sample data.</p>
    </footer>
  );
}
