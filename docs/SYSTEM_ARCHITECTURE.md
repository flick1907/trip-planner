# System Architecture

Modular monolith: one deployable API, one SPA, one PostgreSQL. No microservices.

```mermaid
flowchart LR
  Web[React SPA] -- REST/JSON --> API[Express API]
  Web -- Socket.IO --> API
  API --> PG[(PostgreSQL)]
  API -. Phase 7 .-> Redis[(Redis)]
  Redis --> Worker[BullMQ worker]
  Worker --> PG
  API --> Geo[Geocoding provider]
  API --> Route[Routing provider]
  Web --> Tiles[Map tile provider]
  API -.-> Mail[Email provider]
  API -.-> Obj[Object storage]
```
Worker is the same codebase, separate process entrypoint.

## Module responsibilities and dependencies
Dependencies flow downward only; modules call each other's **service** interface, never another module's repository.

| Module | Responsibility | Depends on |
|---|---|---|
| auth | register/login, sessions, password reset | users |
| users | profile, settings | — |
| trips | trip CRUD, status, archive | membership |
| membership | TripMember, roles, invitations, `requireTripRole` | users |
| places | Place records, geocode lookup | maps |
| destinations | trip-scoped suggestions/alternatives | trips, places |
| itinerary | days, items, ordering, versions | trips, destinations |
| polls | polls, options, votes, decisions | trips, destinations |
| budget | budget, categories, estimates, planned-spend calc | trips, itinerary, destinations |
| expenses | expenses, shares, balances, settlements | trips, membership |
| maps | provider abstraction (geocode, route, tiles config) | — |
| notifications | in-app notifications, email dispatch | membership |
| attachments | upload metadata, storage adapter (Phase 7+) | trips |
| audit | AuditEvent writer | — |
| realtime | socket auth, rooms, event emitter | membership |

## Folder structure (per module)
```
apps/api/src/modules/<name>/
  <name>.routes.ts       // Express router, binds middleware + controller
  <name>.controller.ts   // parse req → call service → shape response (no business rules)
  <name>.service.ts      // business rules, authorisation-aware logic, transactions
  <name>.repository.ts   // Prisma queries only
  <name>.schemas.ts      // re-exports Zod from packages/shared
  <name>.events.ts       // domain events emitted (optional)
```
Shared: `src/middleware` (auth, tripContext, validate, rateLimit, errorHandler), `src/lib` (db, logger, config, errors, money).

## Request flow
`request → requestId → helmet/cors → rateLimit → authenticate → [tripContext] → validate(Zod) → controller → service → repository → response envelope`.
`tripContext` loads the caller's active TripMember for `:tripId` and attaches `req.member`; non-members get **404**. Services receive `(actor, input)`; they never read `req`.

## Validation boundaries
1. HTTP edge: Zod (shape, types, lengths). 2. Service: business rules (state transitions, deadlines, role checks). 3. DB: constraints (uniqueness, FK, CHECK) as last line of defence.

## Error handling
Throw typed `AppError(code, httpStatus, message, details?)`. Central handler maps to the envelope in API_SPECIFICATION.md; unknown errors → 500 `INTERNAL`, logged with requestId, no stack in response. Prisma errors mapped: P2002→409 `CONFLICT`, P2025→404 `NOT_FOUND`, serialization failure→retry then 409.

## Transaction boundaries (all via `prisma.$transaction`)
- Create trip + owner TripMember + default budget.
- Accept invitation: lock invitation row, check expiry/uses, create member, increment uses.
- Cast vote: upsert on (pollId, userId) after checking poll open.
- Close poll + record decision + confirm destination.
- Create expense + shares + audit event.
- Confirm settlement + audit.
- Reorder itinerary items (single tx, version check).
Isolation: `READ COMMITTED` with row-level `SELECT … FOR UPDATE` where noted; invitation and expense balance recomputation use `SERIALIZABLE` with retry (max 3).

## Background jobs (Phase 7; before that, run via in-process timers is NOT used—deadline check is lazy)
Until Redis exists: poll closure is **lazy** (evaluated on read and on vote; a `closedAt` is written when first observed past deadline). With BullMQ: `poll.close` (delayed), `invitation.expire` sweep (hourly), `email.send`, `notification.fanout`. Jobs are idempotent and keyed by entity id.

## Real-time
Socket.IO server attached to the same HTTP server; REST remains the write path, sockets only broadcast invalidation/event messages. See REALTIME_COLLABORATION.md.

## External integrations
Behind interfaces in `modules/maps` (`GeocodingProvider`, `RoutingProvider`). Timeouts 5s, one retry, circuit-breaker-lite (fail fast for 30s after 5 consecutive failures). See MAPS_AND_EXTERNAL_INTEGRATIONS.md.

## Configuration
Zod-validated env at boot (`config.ts`); app refuses to start on missing required vars. Secrets never logged.

## Observability
pino structured logs with requestId, userId, tripId; `/healthz` (process) and `/readyz` (DB).
