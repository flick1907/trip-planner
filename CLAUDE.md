# RENDEZVOUS — Claude Code Project Guide

RENDEZVOUS is a collaborative group trip-planning web app: destination discovery → discussion → voting → budget → itinerary → expense tracking → final itinerary.

**Status:** Phase 0 (scaffold) and Phase 1 (auth) implemented; see docs/IMPLEMENTATION_PLAN.md. Docs in `docs/` are the source of truth.

## Stack (see docs/DECISIONS.md for reasoning)
- Frontend: React, TypeScript, Vite, Tailwind, shadcn/ui, Lucide, React Router, TanStack Query, React Hook Form + Zod
- Backend: Node.js, Express, TypeScript, REST, Prisma, PostgreSQL (modular monolith)
- Maps: MapLibre GL JS behind a provider abstraction (geocoding + routing)
- Realtime: Socket.IO (Phase 7). Redis/BullMQ only when Phase 7 needs them.

## Planned layout
```
/apps/web      React client
/apps/api      Express API (src/modules/<domain>/{routes,controller,service,repository,schemas}.ts)
/packages/shared   Zod schemas + shared types (single source for request/response contracts)
/docs          Specification (this guide's source)
```
Confirm against the actual repo before creating anything.

## Where to find things
| Need | Read |
|---|---|
| What the product does, MVP scope | docs/PRODUCT_SPEC.md, docs/USER_FLOWS.md |
| Module boundaries, request flow, errors | docs/SYSTEM_ARCHITECTURE.md |
| Tables, constraints, ER diagram | docs/DATABASE_SCHEMA.md |
| Endpoints, envelopes, error codes | docs/API_SPECIFICATION.md |
| Roles, permission matrix, tokens | docs/AUTH_AND_PERMISSIONS.md |
| Socket events, rooms, conflicts | docs/REALTIME_COLLABORATION.md |
| Money math, balances, settlements | docs/EXPENSE_AND_SETTLEMENT_LOGIC.md |
| Map/geocoding/routing providers, fallbacks | docs/MAPS_AND_EXTERNAL_INTEGRATIONS.md |
| Screens, layouts, a11y | docs/UI_UX_GUIDELINES.md |
| Tokens, colours, components | docs/DESIGN_SYSTEM.md |
| Phases and acceptance criteria | docs/DEVELOPMENT_ROADMAP.md |
| Tests | docs/TESTING_STRATEGY.md |
| Security | docs/SECURITY.md |
| Deferred ideas | docs/FUTURE_ENHANCEMENTS.md |
| Why we chose X | docs/DECISIONS.md |

## Hard rules
1. **Inspect before editing.** Read the relevant files (and the relevant doc) before modifying anything.
2. **Do not invent** APIs, DB fields, enums, events, or features not in the docs. If something is missing, propose a doc change first (add to DECISIONS.md as "Proposed"), then implement after approval.
3. **Update docs in the same change** whenever an API contract, schema, permission, or event changes.
4. **No hardcoded domain data**: no seeded destinations, hotels, fake users, fake expenses. Dev seed scripts may create only an empty test user via a clearly-labelled test fixture, never shipped to production.
5. **Money is integer minor units** (`bigint`/`int` + ISO 4217 currency). No floats. See EXPENSE_AND_SETTLEMENT_LOGIC.md.
6. **Authorisation on every trip-scoped query**: resolve membership server-side; never trust a client-supplied role or userId.
7. **Validate at boundaries** with Zod schemas from `packages/shared`; validate again in services only for business rules.
8. **Business logic lives in services**, not route handlers. Repositories own Prisma calls.
9. **Provenance**: data is labelled `user_provided`, `external_api`, `calculated`, or `confirmed`. Never present an estimate as a booking.
10. **No unrequested dependencies.** Any new dependency needs a DECISIONS.md entry.
11. Don't claim an integration works until it is implemented and tested.
12. Don't build future-enhancement features (AI, 3D map, payments) in the MVP.

## Agent ownership (avoid file conflicts)
- `backend-architect`: `apps/api/**`, `packages/shared/**` (contracts), API/architecture/auth docs
- `frontend-engineer`: `apps/web/**`, UI docs
- `database-reviewer`: reviews `prisma/schema.prisma` and migrations; edits only schema/migrations/DATABASE_SCHEMA.md when asked
- `qa-engineer`: `**/*.test.ts`, `e2e/**`, TESTING_STRATEGY.md; does not change production code (reports bugs)
Only one agent edits a given file at a time. Contract changes go: backend-architect updates `packages/shared` → frontend consumes.

## Conventions
- TypeScript `strict: true`, no `any` without comment.
- IDs are UUID v7 (or cuid2; see DECISIONS D-006). Timestamps UTC `timestamptz`; dates for trip days are `date` (no timezone).
- API JSON is camelCase; DB columns snake_case via Prisma `@map`.
- Conventional commits; one phase deliverable per PR.
