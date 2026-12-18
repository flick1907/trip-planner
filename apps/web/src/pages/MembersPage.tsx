import { can, type Invitation, type Member, type TripWithMembership } from '@rendezvous/shared';
import { Check, Copy, Link2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm';
import { ErrorState, Loading } from '@/components/ui/states';
import {
  useChangeRole,
  useCreateInvitation,
  useInvitations,
  useMembers,
  useRemoveMember,
  useRevokeInvitation,
  useTransferOwnership,
} from '@/features/trips/api';
import { ApiError } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';

type Pending =
  | { kind: 'remove'; member: Member }
  | { kind: 'leave'; member: Member }
  | { kind: 'transfer'; member: Member }
  | { kind: 'revoke'; invitation: Invitation };

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

export function MembersPage() {
  const { trip, membership: me } = useOutletContext<TripWithMembership>();
  const navigate = useNavigate();
  const members = useMembers(trip.id);
  const canInvite = can(me.role, 'invitation.manage');
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changeRole = useChangeRole(trip.id);
  const remove = useRemoveMember(trip.id);
  const transfer = useTransferOwnership(trip.id);
  const revoke = useRevokeInvitation(trip.id);

  const run = async () => {
    if (!pending) return;
    setError(null);
    try {
      if (pending.kind === 'revoke') await revoke.mutateAsync(pending.invitation.id);
      else if (pending.kind === 'transfer') await transfer.mutateAsync(pending.member.id);
      else await remove.mutateAsync(pending.member.id);
      setPending(null);
      if (pending.kind === 'leave') navigate('/trips', { replace: true });
    } catch (e) {
      setError(errMsg(e));
      setPending(null);
    }
  };

  const canRemove = (m: Member) =>
    m.id !== me.id &&
    m.role !== 'owner' &&
    can(me.role, m.role === 'admin' ? 'member.removeAdmin' : 'member.removeMember');

  if (members.isPending) return <Loading />;
  if (members.error) return <ErrorState error={members.error} retry={members.refetch} />;
  const active = members.data.filter((m) => m.status === 'active');
  const former = members.data.filter((m) => m.status !== 'active');

  return (
    <div className="flex max-w-[760px] flex-col gap-10">
      {error && (
        <p role="alert" className="rounded-sm bg-bg-subtle px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      )}
      {canInvite && trip.status !== 'archived' && (
        <InvitePanel
          tripId={trip.id}
          canGrantAdmin={can(me.role, 'invitation.grantAdmin')}
          onRevoke={(i) => setPending({ kind: 'revoke', invitation: i })}
        />
      )}

      <section aria-labelledby="who">
        <h2 id="who" className="mb-3">
          Who's in
        </h2>
        <ul className="divide-y divide-border rounded-md border border-border bg-surface">
          {active.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full bg-primary-soft text-[13px] font-medium"
                >
                  {m.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span>
                  {m.displayName}
                  {m.id === me.id && <span className="text-text-muted"> (you)</span>}
                </span>
                {m.role !== 'member' && (
                  <Badge tone={m.role === 'owner' ? 'filled' : 'soft'}>{m.role}</Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {can(me.role, 'member.changeRole') && m.role !== 'owner' && (
                  <Button
                    variant="ghost"
                    loading={changeRole.isPending && changeRole.variables?.memberId === m.id}
                    onClick={() =>
                      changeRole
                        .mutateAsync({
                          memberId: m.id,
                          role: m.role === 'admin' ? 'member' : 'admin',
                        })
                        .catch((e) => setError(errMsg(e)))
                    }
                  >
                    {m.role === 'admin' ? 'Make member' : 'Make admin'}
                  </Button>
                )}
                {can(me.role, 'trip.transferOwnership') && m.id !== me.id && (
                  <Button
                    variant="ghost"
                    onClick={() => setPending({ kind: 'transfer', member: m })}
                  >
                    Make owner
                  </Button>
                )}
                {canRemove(m) && (
                  <Button
                    variant="ghost"
                    className="text-danger"
                    onClick={() => setPending({ kind: 'remove', member: m })}
                  >
                    Remove
                  </Button>
                )}
                {m.id === me.id && me.role !== 'owner' && (
                  <Button
                    variant="ghost"
                    className="text-danger"
                    onClick={() => setPending({ kind: 'leave', member: m })}
                  >
                    Leave trip
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {me.role === 'owner' && active.length > 1 && (
          <p className="mt-2 text-[13px] text-text-muted">
            To leave this trip, first make someone else the owner.
          </p>
        )}
        {former.length > 0 && (
          <details className="mt-4 text-text-muted">
            <summary className="cursor-pointer text-[13px]">
              Former members ({former.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-1 text-[13px]">
              {former.map((m) => (
                <li key={m.id}>
                  {m.displayName} — {m.status === 'left' ? 'left' : 'removed'}
                  {m.leftAt && ` on ${formatDate(m.leftAt)}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <ConfirmDialog
        open={!!pending}
        onClose={() => setPending(null)}
        onConfirm={run}
        busy={remove.isPending || transfer.isPending || revoke.isPending}
        destructive={pending?.kind !== 'transfer'}
        title={
          pending?.kind === 'remove'
            ? `Remove ${pending.member.displayName}?`
            : pending?.kind === 'leave'
              ? 'Leave this trip?'
              : pending?.kind === 'transfer'
                ? `Make ${pending.member.displayName} the owner?`
                : 'Revoke this invite link?'
        }
        confirmLabel={
          pending?.kind === 'remove'
            ? 'Remove'
            : pending?.kind === 'leave'
              ? 'Leave trip'
              : pending?.kind === 'transfer'
                ? 'Make owner'
                : 'Revoke link'
        }
      >
        {pending?.kind === 'remove' &&
          'They lose access right away. Their past votes and expenses stay in the trip history.'}
        {pending?.kind === 'leave' &&
          'You lose access right away. Your past votes and expenses stay in the trip history.'}
        {pending?.kind === 'transfer' &&
          'You become an admin. Only the owner can archive the trip or change roles.'}
        {pending?.kind === 'revoke' && 'Anyone who has this link can no longer use it to join.'}
      </ConfirmDialog>
    </div>
  );
}

function InvitePanel({
  tripId,
  canGrantAdmin,
  onRevoke,
}: {
  tripId: string;
  canGrantAdmin: boolean;
  onRevoke: (i: Invitation) => void;
}) {
  const invitations = useInvitations(tripId, true);
  const create = useCreateInvitation(tripId);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [asAdmin, setAsAdmin] = useState(false);

  const generate = async () => {
    setCopied(false);
    const r = await create.mutateAsync(asAdmin ? { roleOnJoin: 'admin' } : {});
    setUrl(r.url);
  };
  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };
  const open = invitations.data?.filter((i) => i.status === 'pending') ?? [];

  return (
    <section aria-labelledby="invite" className="rounded-md border border-border bg-surface p-5">
      <h2 id="invite" className="font-sans text-[18px] leading-[26px]">
        Invite people
      </h2>
      <p className="mt-1 text-text-muted">
        Links expire after 7 days. Anyone with the link can join after signing in.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={generate} loading={create.isPending}>
          <Link2 className="size-4" strokeWidth={1.75} aria-hidden />
          Create invite link
        </Button>
        {canGrantAdmin && (
          <label className="inline-flex min-h-11 items-center gap-2 text-[13px] md:min-h-0">
            <input
              type="checkbox"
              checked={asAdmin}
              onChange={(e) => setAsAdmin(e.target.checked)}
            />
            Joins as admin
          </label>
        )}
      </div>
      {create.error && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {errMsg(create.error)}
        </p>
      )}
      {url && (
        <div className="mt-4">
          <label htmlFor="invite-url" className="text-[13px] font-medium">
            Copy this link now — it won't be shown again
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="invite-url"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
              className="h-10 min-w-0 flex-1 rounded-sm border border-border-strong bg-bg-subtle px-3 text-[13px]"
            />
            <Button variant="secondary" onClick={copy} aria-live="polite">
              {copied ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Copy className="size-4" aria-hidden />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      )}
      {open.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[12px] font-medium tracking-[0.04em] text-text-muted uppercase">
            Active links
          </h3>
          <ul className="mt-2 divide-y divide-border">
            {open.map((i) => (
              <li
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]"
              >
                <span className="tabular-nums">
                  Created {formatDateTime(i.createdAt)} · expires {formatDateTime(i.expiresAt)} ·
                  used {i.useCount}
                  {i.maxUses ? ` of ${i.maxUses}` : ''}
                  {i.roleOnJoin === 'admin' && ' · joins as admin'}
                </span>
                <Button variant="ghost" className="text-danger" onClick={() => onRevoke(i)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
