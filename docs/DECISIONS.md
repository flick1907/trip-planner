# Decisions Log

Format: ID · Decision · Reason · Status.

## Accepted
- **D-001 Modular monolith** · simplest deployable unit for ≤ small teams; modules enforce boundaries by convention + lint (no cross-module repository imports).
- **D-002 Monorepo with npm workspaces** and `packages/shared` Zod schemas · one source of API contracts for client and server; avoids drift. No Nx/Turborepo until build times demand.
- **D-003 REST + Zod** (no GraphQL/tRPC) · required REST; Zod gives runtime validation shared across tiers.
- **D-004 Prisma + PostgreSQL** · as specified. Raw SQL migrations allowed for partial unique indexes and CHECK constraints Prisma cannot express (checked into `prisma/migrations`).
- **D-005 Money = integer minor units** · exactness; bigint in DB.
- **D-006 IDs: UUID v7 generated in app** [ASSUMPTION] · sortable, non-guessable-enough; authorisation never relies on ID secrecy.
- **D-007 Access JWT + rotating opaque refresh cookie** · small access-token blast radius, server-revocable sessions.
- **D-008 argon2id** · current recommendation; fallback bcrypt if native install is a problem.
- **D-009 Optimistic locking (`version`) rather than OT/CRDT** · discrete records, small groups.
- **D-010 Fractional-index ordering** for itinerary items · reorders touch one row.
- **D-011 Sockets are notifications only**; REST remains write path · single validation/authorisation path.
- **D-012 Lazy poll closure first; BullMQ/Redis deferred to Phase 7** · avoid infrastructure until needed.
- **D-013 MapLibre GL JS + provider abstraction** · open-source, vendor-neutral; provider chosen later (OPEN Q2).
- **D-014 Derived balances, not stored** · single source of truth, no drift.
- **D-015 Archive/void instead of delete** for financial and membership history.
- **D-016 React Hook Form + Zod resolver** as the form solution · reuses shared schemas.
- **D-017 No RAG/AI in MVP** · not needed by core product.
- **D-018 Concrete dependency justifications**: `argon2` (password hashing), `zod` (validation), `pino` (structured logs), `helmet`/`express-rate-limit` (security headers/throttling), `socket.io` (Phase 7 realtime incl. fallback & reconnection), `bullmq`+`redis` (Phase 7 only if delayed jobs/email needed), `fast-check` (money property tests), `@playwright/test` (e2e). Anything else requires a new entry.
- **D-019 Phase 0/1 tooling & runtime deps** (approved 2026-12-19) · `jose` (JWT sign/verify, no native deps), `cookie-parser` (refresh cookie), `cors` (origin allow-list), `pino-http` (request logging), `@prisma/adapter-pg`+`pg` (required driver adapter in Prisma 7), `tsx` (dev runner), `vitest`+`supertest`+`@testing-library/*`+`jsdom` (per TESTING_STRATEGY), `eslint`+`typescript-eslint`+`prettier`, `tailwindcss`+`@tailwindcss/vite`, shadcn helpers `clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/react-slot`. npm 11 `allowScripts` approves install scripts for argon2, prisma, @prisma/engines, esbuild only. Versions: TypeScript pinned to 6.0.x because typescript-eslint does not yet support TS 7; Prisma 7.x (8 is RC).
- **D-020 Phase 0 split** · roadmap Phase 1 tooling is executed first as "Phase 0" (see IMPLEMENTATION_PLAN.md); no scope change.
- **D-021 Audit append-only via trigger** · a `BEFORE UPDATE OR DELETE` trigger on `audit_events` instead of DB role grants, so it holds regardless of which role the app uses (managed Postgres often gives one owner role). Role separation can still be added in Phase 9.
- **D-022 Typefaces: Fraunces + Inter, self-hosted** via `@fontsource-variable/fraunces` and `@fontsource-variable/inter` (2026-12-19, landing redesign) · DESIGN_SYSTEM already named them and required self-hosting; resolves the typeface half of OPEN Q4 (brand logo still open).
- **D-023 Landing page may show labelled illustrative previews** (product-owner request, 2026-12-19) · supersedes UI_UX_GUIDELINES "none fabricated… No sample trips" for the **landing page only**. Sample data lives in `apps/web/src/features/landing/content.ts`, is rendered with a visible "Preview · sample data" label, never touches the API/DB, and never appears inside the app. No motion library added: CSS transitions + IntersectionObserver cover the reveals. Photos are self-hosted from Unsplash (Unsplash License) under `apps/web/public/images/landing/`.

## Proposed (implemented in Phase 2 as the smallest reading of the spec; confirm or change)
- **P-1 Removed members cannot rejoin via invite link** (410 `INVITATION_INVALID`); members who *left* can, and their original `TripMember` row is reactivated (history kept). Spec is silent; the alternative lets a removed person walk back in with any live link.
- **P-2 Invitation `accepted` status** is set when `use_count` reaches `max_uses`; unlimited links stay `pending` until revoked/expired. `expired` is computed lazily from `expires_at` (no sweep job before Phase 7).
- **P-3 Invite limits**: `expiresInDays` 1–30 (default 7); `maxUses` 1–25; only the owner may create `roleOnJoin: admin` links (same rule as promoting to admin).
- **P-4 Group size 25 enforced on accept** (409 `CONFLICT`), per OPEN Q9 assumption.
- **P-5 Archived trips are read-only** for trip edits and invitations (409 `CONFLICT`); pending links stop working (410).
- **P-6 Password change does not revoke other sessions** (spec silent). Recommend revoking all other sessions; needs approval.

## Repository conflicts
No existing repository was found in the environment when these docs were authored; there are no conflicts to reconcile. **On first real use, Claude Code must inspect the actual repo and record any conflicts here before scaffolding.**

## Open (need product-owner input)
1. **MVP cut**: confirm MVP = Phases 1–5 + map markers + print view; realtime and email after.
2. **Map/geocoding/routing vendor** and budget for API usage (verify current free tiers/terms).
3. **Multi-currency**: confirm trip-currency-only expenses for MVP.
4. ~~Typeface~~ (resolved D-022) · brand logo/wordmark still open.
5. **Expense lock rule** after settlement (see EXPENSE doc) and behaviour when a member leaves with a balance.
6. **Email provider** and whether email verification is required at signup.
7. **Hosting target** (e.g., Render/Fly/Railway/VPS) and managed Postgres.
8. **Poll creation permission**: any member vs admins only (default: any member).
9. **Max trip length** (90 days assumed) and group size limit (assumed 25).
10. **Account deletion/data export** scope.
