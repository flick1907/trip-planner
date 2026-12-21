# Implementation Plan

**Status (2026-12-19):** Phase 0 ✅ · Phase 1 ✅ · Phase 2 ✅ (backend + UI; trip edit/archive UI deferred to a later pass). Also done ahead of their phases (pure, vendor-independent): `computeShares`/`computeBalances`/`suggestTransfers` (Phase 5) and `keyBetween` fractional ordering (Phase 3) in `packages/shared`, with property tests. Phase 3 in progress: Q2 resolved by D-024; places search, destinations CRUD and the Discover UI (search combobox, suggest form, list + map) done. Itinerary backend (days/items, ordering, move, version locking, edit policy; 5 integration tests) and itinerary UI (day rail, drag + keyboard reorder, inline edit, propose/accept, day map) done; trip-timing insights (D-026) done. Remaining in Phase 3: route legs (needs a routing vendor), realtime is Phase 7. Phase 4 ✅ (polls, votes, decisions; 7 integration tests; Decisions UI). Also done: strict planning rules (D-027), Gemini AI Planner with per-user credits (D-028), India date-driven recommendations + Explore page (D-029), visual refresh (D-030). Phase 5 ✅ (2026-12-20, D-032): expenses, shares, balances, settlements, Money UI; per-member budgets via D-031. Group-level Budget/BudgetCategory is still not built. Phase 8a ✅ (2026-12-20, D-033): final itinerary API + "Final plan" page with A4 print. Phase 6a+6b ✅ (2026-12-21, D-034): trip Map tab (group ideas coloured per member, day routes on roads, per-leg distance/time, day feasibility). Phase 7 live co-planning ✅ (2026-12-21, D-035): Socket.IO change fan-out, presence, live toasts. Next: Phase 9 hardening.

Execution order for DEVELOPMENT_ROADMAP.md. The roadmap is the source of truth for scope and acceptance criteria; this file only says **how and in what order** we build. Each phase = one PR, green CI, docs updated in the same change.

Legend: **Gate** = must be true before the next phase starts.

## Phase 0 — Repository bootstrap (split out of roadmap Phase 1 "tooling")
- git repo, `.gitignore`, `.editorconfig`, `.nvmrc`.
- npm workspaces: `apps/web`, `apps/api`, `packages/shared` (D-002).
- `tsconfig.base.json` (`strict: true`), ESLint flat config (bans `$queryRawUnsafe`, cross-module repository imports later), Prettier.
- Root scripts: `lint`, `typecheck`, `test`, `build`, `dev`.
- `.env.example` (names only), GitHub Actions CI: install → lint → typecheck → test (Postgres service container).
- **Gate:** `npm run lint && npm run typecheck && npm test` pass on an empty skeleton.

## Phase 1 — Foundation & authentication
Backend (`apps/api`)
1. `lib/config.ts` Zod-validated env; `lib/logger.ts` (pino); `lib/errors.ts` (`AppError`, codes from API spec); `lib/db.ts` Prisma client.
2. Middleware: `requestId`, helmet, CORS allow-list, global rate limit, `authenticate` (Bearer JWT), `validate(zod)`, `errorHandler` (envelope + Prisma error mapping).
3. Prisma: `User`, `Session` + initial migration (citext extension).
4. `modules/auth`: register, login, refresh (rotation + family reuse detection), logout; argon2id; auth rate limit (IP+email); refresh cookie `HttpOnly; SameSite=Lax; Path=/api/v1/auth`; `X-Requested-With` required on cookie endpoints.
5. `modules/users`: `GET/PATCH /me`, `POST /me/password` (revokes other sessions).
6. `/healthz`, `/readyz`.

Shared (`packages/shared`): `envelope`, `errorCodes`, auth + user schemas.

Frontend (`apps/web`): Vite + Tailwind v4 with DESIGN_SYSTEM tokens as CSS variables; shadcn-style Button/Input/Label primitives; router with `/`, `/login`, `/signup`, `/trips` (protected, empty state), `/settings` placeholder deferred; auth provider (access token in memory, silent refresh on load and on 401); RHF + shared Zod schemas.

Tests: shared schema units; token/session service units; API integration on real Postgres (register/login/refresh rotation/reuse/logout/rate limit/me); web protected-route redirect.
- **Gate:** roadmap Phase 1 acceptance (argon2id, rotation + reuse detection, auth rate limits, protected redirect, CI green).

## Phase 2 — Trips, members, invitations
Order: schema (Trip, TripMember, TripInvitation, AuditEvent + partial unique owner index via raw SQL migration) → `permissions.ts` table + unit tests → `tripContext` middleware (404 for non-members) → trips service/routes → membership + invitations (SERIALIZABLE accept with retry) → audit writer → UI (dashboard list, create trip, members, `/join/:token`).
- **Gate:** generated role × endpoint matrix suite and IDOR suite exist and pass; they are reused by every later phase.

## Phase 3 — Destinations & collaborative itinerary
Pre-req: resolve OPEN Q2 (geocoding vendor). Order: `maps` provider interface + stub server for tests → Place/Destination → fractional index util in `packages/shared` (property tests) → ItineraryDay/Item with `version` locking → discover + itinerary UI (keyboard reorder alternative, conflict banner).

## Phase 4 — Voting & decisions
Poll/Option/Vote/Decision; composite FK (option_id, poll_id); lazy closure with injectable clock; visibility masking in service; decision tx confirms destination.

## Phase 5 — Budget, expenses, settlements
Order: `computeShares`, balances, transfers in `packages/shared` with fast-check **first** → Budget APIs → Expense/Share (create tx) → Settlement (SERIALIZABLE confirm) → Money UI. Pre-req: OPEN Q5 (lock rule) answered or ASSUMPTION kept.

## Phase 6a — Map markers (MVP) / 6b routing (post-MVP)
## Phase 8a — Final itinerary + print CSS (MVP)
**MVP release after 6a + 8a.**

## Post-MVP
Phase 7 realtime/notifications/email (Redis/BullMQ only if needed), 6b routing, 8b server PDF, Phase 9 hardening & deployment (OPEN Q7 hosting).

## Open questions blocking specific phases
| Phase | Needs |
|---|---|
| 3 | Q2 map/geocoding vendor |
| 5 | Q3 currency, Q5 expense lock rule |
| 7 | Q6 email provider |
| 9 | Q7 hosting |
