import { LogOut } from 'lucide-react';
import { Link, Outlet } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';

export function AppShell() {
  const { state, logout } = useAuth();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface">
        <nav className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4">
          <Link to="/trips" className="font-serif text-[18px] font-semibold">
            Rendezvous
          </Link>
          {state.status === 'authed' && (
            <div className="flex items-center gap-3">
              <span className="hidden text-[13px] text-text-muted sm:inline">
                {state.user.displayName}
              </span>
              <Button variant="ghost" onClick={logout}>
                <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
                Log out
              </Button>
            </div>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-[1120px] px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
