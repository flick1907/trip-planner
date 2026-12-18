import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Loading } from '@/components/ui/states';
import { useAcceptInvitation, useInvitationPreview } from '@/features/trips/api';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/** USER_FLOWS F2. Token is consumed only when the user presses Join. */
export function JoinPage() {
  const { token = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { state } = useAuth();
  const preview = useInvitationPreview(token);
  const accept = useAcceptInvitation();

  const join = async () => {
    const r = await accept.mutateAsync(token);
    navigate(`/trips/${r.trip.id}`, { replace: true });
  };

  let body;
  if (preview.isPending || state.status === 'loading') body = <Loading rows={2} />;
  else if (preview.error)
    body = (
      <>
        <h1>This invite can't be used</h1>
        <p className="mt-2 text-text-muted">
          {preview.error instanceof ApiError ? preview.error.message : 'Something went wrong'}. Ask
          the trip organiser for a new link.
        </p>
      </>
    );
  else
    body = (
      <>
        <p className="text-text-muted">{preview.data.organiserName} invited you to plan</p>
        <h1 className="mt-1">{preview.data.tripName}</h1>
        {accept.error && (
          <p
            role="alert"
            className="mt-4 rounded-sm bg-bg-subtle px-3 py-2 text-[13px] text-danger"
          >
            {accept.error instanceof ApiError ? accept.error.message : 'Something went wrong'}
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          {state.status === 'authed' ? (
            <Button onClick={join} loading={accept.isPending}>
              Join trip
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link to="/signup" state={{ from: location.pathname }}>
                  Create an account to join
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/login" state={{ from: location.pathname }}>
                  Log in
                </Link>
              </Button>
            </>
          )}
        </div>
      </>
    );

  return (
    <main className="mx-auto w-full max-w-[480px] px-4 py-16">
      <Link to="/" className="font-serif text-[18px] font-semibold">
        Rendezvous
      </Link>
      <div className="mt-10">{body}</div>
    </main>
  );
}
