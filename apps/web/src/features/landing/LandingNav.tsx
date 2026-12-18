import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { nav } from './content';

export function useStartHref() {
  const { state } = useAuth();
  // Signed-out users sign up first, then land on the create-trip form.
  return state.status === 'authed'
    ? ({ to: '/trips/new' } as const)
    : ({ to: '/signup', state: { from: '/trips/new' } } as const);
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn('font-serif text-[19px] font-semibold tracking-[0.14em] uppercase', className)}
    >
      Rendezvous
    </Link>
  );
}

export function LandingNav() {
  const { state } = useAuth();
  const start = useStartHref();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const account =
    state.status === 'authed' ? (
      <Link to="/trips" className="text-[15px] text-text-muted hover:text-text">
        Your trips
      </Link>
    ) : (
      <Link to="/login" className="text-[15px] text-text-muted hover:text-text">
        Log in
      </Link>
    );

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-[background-color,border-color] duration-200',
        scrolled || open
          ? 'border-border bg-bg/95 backdrop-blur-sm'
          : 'border-transparent bg-transparent',
      )}
    >
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 md:px-8"
      >
        <Wordmark />
        <ul className="hidden items-center gap-8 md:flex">
          {nav.map((n) => (
            <li key={n.href}>
              <a
                href={n.href}
                className="text-[15px] text-text-muted transition-colors hover:text-text"
              >
                {n.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="hidden items-center gap-5 md:flex">
          {account}
          <Button asChild>
            <Link {...start}>Create a trip</Link>
          </Button>
        </div>
        <button
          type="button"
          className="grid size-11 place-items-center rounded-md md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? (
            <X className="size-5" strokeWidth={1.75} />
          ) : (
            <Menu className="size-5" strokeWidth={1.75} />
          )}
        </button>
      </nav>
      {open && (
        <div id="mobile-nav" className="border-t border-border px-5 pb-6 md:hidden">
          <ul className="flex flex-col py-2">
            {nav.map((n) => (
              <li key={n.href}>
                <a
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center text-[17px]"
                >
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
            {account}
            <Button asChild>
              <Link {...start}>Create a trip</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
