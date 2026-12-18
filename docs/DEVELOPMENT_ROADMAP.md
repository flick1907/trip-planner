# Development Roadmap

Dependency chain: 1 → 2 → 3 → (4, 5 parallel after 3 where practical) → 6 → 7 → 8 → 9. Testing is continuous; Phase 9 hardens.
**MVP = Phases 1–5 + minimal map (Phase 6a: markers only) + print view (Phase 8a).**

## Phase 1 — Foundation & authentication
Scope: monorepo, tooling, CI, config, DB, auth, app shell. Dependencies: none.
Tasks: init npm workspaces (`apps/web`, `apps/api`, `packages/shared`); TS strict, ESLint, Prettier; Vite+Tailwind+shadcn; Express app skeleton, error handler, request id, pino; Prisma + initial migration (User, Session); register/login/refresh/logout/me; Zod shared schemas; auth pages; design tokens in Tailwind; `.env.example`; GitHub Actions (lint, typecheck, test).
Output: user can sign up, log in, stay logged in, log out. 
Acceptance: argon2id hashes; refresh rotation + reuse detection; rate limits on auth; protected route redirect; CI green.
Tests: auth unit/integration, token rotation, validation, lint in CI.

## Phase 2 — Trips, members, invitations
Dependencies: P1. Tasks: Trip/TripMember/TripInvitation/AuditEvent tables and constraints; tripContext middleware; permission table; trip CRUD; invitation create/preview/accept/revoke; members page; dashboard & create-trip UI.
Acceptance: non-member gets 404 on every trip route; exactly one owner (DB-enforced); expired/revoked/over-used invite rejected; leave/remove behaviour; ownership transfer.
Tests: authorisation matrix suite (role × endpoint), invitation expiry/concurrency (two simultaneous accepts with max_uses=1), IDOR tests.

## Phase 3 — Destinations & collaborative itinerary
Dependencies: P2. Tasks: maps module with geocoding provider (decide OPEN Q2 first), Place/Destination; discovery UI with search + manual pin; ItineraryDay/Item with fractional ordering, versions; itinerary UI; empty states; audit.
Acceptance: places come only from provider/manual pin; stale edit returns VERSION_CONFLICT and UI resolves; provenance badges.
Tests: reorder property tests, version conflicts, provider failure (mock provider server), role policy.

## Phase 4 — Voting & decisions
Dependencies: P3 (destinations). Tasks: Poll/Option/Vote/Decision; lazy deadline closure; visibility modes; decision recording confirms destination; UI.
Acceptance: one vote per member (DB-enforced); vote change before close; no vote after deadline; hidden results honoured in API (not only UI); tie requires manual decision.
Tests: concurrent duplicate vote, deadline boundary (clock injection), visibility masking, non-member vote.

## Phase 5 — Budget, expenses, settlements
Dependencies: P2 (members), P3 (costs for planned spend). Tasks: `computeShares` + balances + transfers in shared package first (pure, exhaustively tested); Budget tables/APIs; Expense/Share/Settlement; UI (budget bar, ledger, settle up).
Acceptance: sum(net)=0 invariant; share sums equal amount; no floats; voided and pending excluded correctly; history preserved.
Tests: property-based tests (fast-check) for split + balances, edge cases from EXPENSE doc, concurrency on confirm.

## Phase 6 — Interactive map & routing
6a (MVP): MapLibre markers, list sync, detail panel, day filter, mobile sheet. 6b: RoutingProvider, RouteCache, legs endpoint, route lines, durations.
Dependencies: P3. Acceptance: no durations shown without provider data; fallbacks per MAPS doc; marker↔list sync.
Tests: provider failure matrix, component tests for selection sync, mobile viewport e2e.

## Phase 7 — Real-time & notifications
Dependencies: P2–P5. Tasks: Socket.IO, rooms, events, client cache integration; Notification table + UI; Redis/BullMQ only if needed for delayed poll close/email; email invitations (provider decision).
Acceptance: per REALTIME doc; evicted members stop receiving events.
Tests: two-client tests, reconnect, duplicate events.

## Phase 8 — Final itinerary & export
8a (MVP): final itinerary view + print CSS. 8b: server PDF if required (OPEN).
Acceptance: only planned/confirmed data; proposed items flagged; no invented content; A4 print readable.
Tests: composition unit tests, snapshot of print layout, empty-trip state.

## Phase 9 — Testing, security, deployment
Tasks: full e2e suites, security review against SECURITY.md, dependency audit, CSP tuning, backups, deployment (container + managed Postgres; hosting OPEN), monitoring, load sanity (50 concurrent users).
Acceptance: all critical-path e2e green; zero high vulnerabilities; restore-from-backup rehearsed; runbook written.
