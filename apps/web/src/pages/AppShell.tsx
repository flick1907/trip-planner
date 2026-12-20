import { Compass, LogOut, Map } from 'lucide-react';
import { motion } from 'motion/react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { ease, spring } from '@/components/motion';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/trips', label: 'Trips', icon: Map },
  { to: '/explore', label: 'Explore', icon: Compass },
];

export function AppShell() {
  const { state, logout } = useAuth();
  // Animate between top-level screens; trip sub-tabs animate inside TripLayout.
  const section = useLocation().pathname.split('/').slice(0, 3).join('/');
  const name = state.status === 'authed' ? state.user.displayName : '';
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 print:hidden border-b border-border bg-bg/95">
        <nav className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4">
          <Link
            to="/trips"
            className="group flex items-center gap-2 font-serif text-[20px] font-semibold tracking-tight"
          >
            <motion.span
              aria-hidden
              className="grid size-8 place-items-center rounded-lg bg-ink text-[15px] text-[#f3d7c2]"
              whileHover={{ rotate: -8, scale: 1.05 }}
              transition={spring.bouncy}
            >
              R
            </motion.span>
            Rendezvous
          </Link>
          <ul className="flex items-center gap-1">
            {NAV.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium"
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="shell-nav-pill"
                          className="absolute inset-0 rounded-full bg-ink"
                          transition={spring.snappy}
                        />
                      )}
                      <Icon
                        className={cn(
                          'relative size-4',
                          isActive ? 'text-[#f3d7c2]' : 'text-text-muted',
                        )}
                        strokeWidth={1.75}
                        aria-hidden
                      />
                      <span
                        className={cn(
                          'relative',
                          isActive ? 'text-white' : 'text-text-muted hover:text-text',
                        )}
                      >
                        {label}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
          {state.status === 'authed' && (
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden items-center gap-2 text-[13px] text-text-muted sm:inline-flex">
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full bg-primary-soft font-semibold text-primary"
                >
                  {name.slice(0, 1).toUpperCase()}
                </span>
                {name}
              </span>
              <Button variant="ghost" onClick={logout} aria-label="Log out">
                <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 py-8">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: ease.out }}
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
