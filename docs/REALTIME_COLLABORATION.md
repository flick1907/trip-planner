# Real-Time Collaboration (Phase 7)

> **Implemented (2026-12-21, D-035)** with one coarse event, `trip.changed {area}`, in place of the per-entity table below, plus `presence`. Client→server: `trip:join`, `presence:view`, `trip:leave`. Server→client: `trip.changed`, `presence`, `trip:evicted`. Contract: `packages/shared/src/realtime.ts`.

**Principle:** REST is the only write path. Sockets are a one-way fan-out of "something changed" so clients refetch or patch their TanStack Query cache. No OT/CRDT: expected scale is ≤ ~10 concurrent editors per trip, edits are discrete records, and optimistic locking is sufficient.

## Transport
Socket.IO on the API server. Single instance in MVP; for multiple instances add Redis adapter (`@socket.io/redis-adapter`) — justified only then.

## Handshake & authorisation
Client connects with the access token (`auth: { token }`). Server verifies JWT; on `trip:join {tripId}` checks active TripMember, then joins room `trip:<tripId>`. Also room `user:<userId>` for notifications. Token expiry: client reconnects with a fresh token; server disconnects sockets whose member status becomes `left/removed` (`io.in(room).socketsLeave`). Clients cannot emit write events.

## Events (server → client)
Envelope: `{ id: uuid, type, tripId, entityId, version?, actorMemberId, occurredAt, payload }`
| type | payload |
|---|---|
| `member.joined` / `member.left` / `member.roleChanged` | `{memberId, role?}` |
| `destination.created/updated/deleted` | `{destination}` (or id on delete) |
| `itinerary.item.created/updated/moved/deleted` | `{item}` with `version`; moved includes `{fromDate,toDate,position}` |
| `poll.created/closed/decided` | `{pollId}`; `poll.voted` → `{pollId}` only (tallies refetched; respects visibility/anonymity) |
| `budget.updated` | `{}` |
| `expense.created/updated/voided` | `{expenseId}` |
| `settlement.created/confirmed/rejected` | `{settlementId}` |
| `notification.created` (to `user:` room) | `{notificationId, type}` |
Payloads avoid anything the recipient could not read via REST; poll vote events never reveal voter identity.

## Emission
After the DB transaction commits, the service calls `events.emit(...)`. Never emit inside a transaction. Failure to emit never fails the request.

## Reconnection
Socket.IO auto-reconnect with backoff. On reconnect: client re-sends `trip:join` and invalidates active queries for that trip (simple, correct). Optional later: `lastEventId` replay via audit table (not MVP).

## Duplicate / out-of-order handling
Each event has a unique `id`; client keeps last ~200 ids and ignores repeats. For versioned entities, apply only if `event.version > cached.version`; otherwise ignore. Because the fallback is always a refetch, ordering mistakes self-heal.

## Conflict resolution
- **Itinerary items / destinations / expenses**: optimistic locking with `version`. A stale write gets `409 VERSION_CONFLICT` with the current record. UI shows "Updated by Priya just now" with *Keep mine* (re-submit on new version) or *Use theirs*.
- **Reordering**: fractional `position` keys mean concurrent inserts into different gaps never conflict; same-gap concurrent inserts yield valid distinct keys (server regenerates on collision).
- **Deleted while editing**: 404/410 → show removed notice.
- **Votes**: last write wins per (poll,user) (single row).
- Presence/typing indicators: out of scope for MVP (optional "who's viewing" later).

## Testing
Two-client integration tests: A edits, B receives; non-member cannot join room; removed member is evicted; stale version rejected.
