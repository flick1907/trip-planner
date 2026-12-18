import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/lib/auth';

export function ProtectedRoute() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading')
    return (
      <div className="mx-auto mt-16 h-8 w-48 animate-pulse rounded-md bg-bg-subtle" aria-busy />
    );
  if (state.status === 'anon')
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Login/signup: signed-in users go straight to their trips. */
export function GuestOnly() {
  const { state } = useAuth();
  if (state.status === 'authed') return <Navigate to="/trips" replace />;
  return <Outlet />;
}
