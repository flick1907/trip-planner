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
- **D-024 MapTiler resolves OPEN Q2; `maplibre-gl` added** (product-owner request, 2026-12-19). Geocoding: MapTiler Geocoding API, server-side only (`MAPTILER_API_KEY`), behind `GeocodingProvider` with timeout, 1 retry, circuit breaker and 24h cache; failure → 503 `PROVIDER_UNAVAILABLE`, list stays usable. Tiles: MapTiler `streets-v2-light` via `VITE_MAPTILER_KEY` (public key; restrict allowed origins in MapTiler). `place.provider` enum = `maptiler | manual`. Destinations carry `version` for optimistic locking (`VERSION_CONFLICT`). Dependency: `maplibre-gl` (MapLibre GL JS, as named in the stack).
- **D-031 Offbeat spots, personal budget/origin and route plan** (product-owner request, 2026-12-20). (1) *Offbeat spots*: one Wikipedia geosearch call (10 km) with 60-day page views; a spot is "offbeat" if it has ≥ 60 views/60 days (a real, notable place) and ≤ 25% of the area's most-read place; schools, stations, districts etc. are excluded by description; photos first, then quietest. `GET /places/offbeat`. (2) *Personal budget + origin*: implements the spec's `MemberBudgetEstimate` (`PUT /trips/:tripId/budget/estimates/me`) and adds nullable `origin_name/lat/lng` columns plus `GET …/estimates/me`; private to the member. The per-destination cost input was removed from the suggest form (API field kept, optional). (3) *Route plan* `GET /trips/:tripId/route-plan`: OSRM road distance/time matrix (`OSRM_URL`, default public demo — dev only per MAPS doc; use own OSRM/ORS in production), straight-line ×1.35 @45 km/h fallback labelled as such. Exact best visiting order for ≤ 8 places (origin fixed, round trip); suggested only if it saves ≥ 0.5 h. Pace counts only drives between places: relaxed ≤ 2 h/day, hectic ≥ 4 h/day; drives > 7 h flagged; < 1.5 nights per place flagged. (4) *Fares*: no free official Indian train/flight price API exists (Amadeus self-service closed 2026; IRCTC has no public API). Until a keyed provider (e.g. RailRadar for trains, SerpApi Google Flights) is approved and tested, `budget.transport` is `null` and the UI says fares aren't connected — never an invented number. (5) Recommendations now return `trend` (12-month demand profile) and `evidence`, and hide places below `MIN_SCORE` 50 or with < 5 days of weather history.
- **D-030 Visual refresh & motion vocabulary** (product-owner request, 2026-12-19). Ink tone (`--ink`), layered shadows (`--shadow-card`, `--shadow-lift`), `.rv-grain`/`.rv-shimmer` utilities. Motion primitives in `apps/web/src/components/motion.tsx` (TiltCard, Magnetic, NumberTicker, WordReveal, ScoreRing, ParallaxImage, Shimmer, TypingDots) are hand-written on `motion`, *modelled on* Magic UI / Aceternity patterns — no new dependency. Landing "journey": a scroll-pinned section where photos settle into a fanned deck while an SVG route draws (`features/landing/Journey.tsx`); reduced-motion users get a static grid. Rule: motion explains state (enter, reorder, progress, AI thinking), never decorates for its own sake.
- **D-029 Date-driven recommendations, India first** (product-owner request, 2026-12-19). A curated catalogue of 40 Indian places (`recommendations/catalog.ts`) is *reference data* (name, state, coordinates, vibes, Wikipedia article) — not seeded trip data. Score (unit-tested, `recommendations.model.ts`) = seasonality from Wikipedia page views for the trip months (2 yrs) + weather comfort from Open-Meteo history + vibe match, with crowd/price from the D-026 model (relative multiples, never amounts). Images are Wikipedia summary thumbnails rewritten to 960px, credited and linked. External calls are cached on disk (`apps/api/.cache/`, git-ignored), warmed sequentially at start and every 20 min; each request waits ≤ ~4s and ranks what is ready. Optional AI brief (D-028) on top, labelled `ai_generated`. Season signal uses a saturating curve so peak places don't tie. In a trip, Discover shows the top 8 for the trip dates; "Suggest to group" creates a normal destination with a `manual` place at the catalogue coordinates. Endpoints: `GET /recommendations`, `GET /recommendations/brief`.
- **D-028 Gemini integration with credits** (product-owner request, 2026-12-19). Server-side only, REST `generateContent` with `GEMINI_API_KEY` (never sent to the client), model `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), structured JSON output. Overload/timeouts retry once, then fall back through `GEMINI_FALLBACK_MODELS` (default `gemini-flash-lite-latest,gemini-2.5-flash-lite`); a 429 moves to the next model (per-model free quotas); max 4 attempts per message; a rejected key stops at once. Server-wide budget `GEMINI_RPM`=8 / `GEMINI_RPD`=400 (free tier headroom) → `RATE_LIMITED`. Per-user AI Planner credits: `AI_CHAT_CREDITS`=5 user messages per rolling `AI_CREDIT_WINDOW_HOURS`=24, counted from `assistant_messages`, reserved under a per-user advisory lock and refunded if the provider fails. Threads are private to user+trip. The system prompt grounds the model in trip data and forbids claiming bookings or prices; suggestions are validated (times normalised to HH:MM, day range-checked, ≤12) and become itinerary stops only when the user taps add (normal itinerary permissions apply). Payments for more credits: deferred. Supersedes FUTURE_ENHANCEMENTS "AI" for this scope only.
- **D-027 Strict planning rules** (product-owner request, 2026-12-19). "Today" = date at UTC−12 (no user is wrongly blocked). Trips: start and end not in the past (checked only for changed fields), ≥1 night, ≤90 days, start ≤730 days ahead; date changes blocked if they would strand itinerary stops or dated destinations. Itinerary: no adds/edits on past days, timed stops on a day may not overlap (touching allowed), duration must match start/end. Destination dates inside the trip. Polls: deadline ≥5 min ahead, ≤1 year, ≤ trip end; 2–20 options, no duplicate labels (case-insensitive) or repeated destination. Shared in `packages/shared/src/rules.ts` so the UI shows the same errors.
- **D-026 Trip-timing insights from free public data** (product-owner request, 2026-12-19). Not AI/LLM: a transparent scoring model in `apps/api/src/modules/insights/insights.model.ts` (unit-tested). Inputs: Calendarific public holidays (`CALENDARIFIC_API_KEY`, server-only; state-only holidays excluded), Wikipedia page views for the nearest geo-matched article (demand proxy: the trip window + 14-day lead-in over the past 2 years ÷ trailing-year median; ignored below 20 views/day), Open-Meteo historical weather, MapTiler reverse geocoding for the country. Model parameters: +0.15 per major public holiday (max 2), +0.25 per travel-festival date (named list, max 2), +0.1 for a long weekend; crowd level thresholds 0.9/1.15/1.5; price = relative multiple of a normal week (range ±), **never an amount**. All output `provenance: calculated`, labelled "Estimate" in UI with sources. Real price ranges will come from users' logged expenses once Phase 5 exists. In-process TTL cache (shortcut; Redis when multi-instance). Supersedes FUTURE_ENHANCEMENTS for this narrow, non-AI feature only.
- **D-025 `motion` (Framer Motion) for UI animation** (product-owner request, 2026-12-19). Used for page/tab transitions, list enter/exit/layout, popovers and map pins. Wrapped in `<MotionConfig reducedMotion="user">` so OS reduced-motion is respected. Supersedes D-023's "no motion library" for app screens.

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

## D-032 — Phase 5 expenses: scope as shipped (2026-12-20)
**Status:** Accepted (implemented).
- Permission key `expense.manage` (admin, owner) covers the organiser column for void, recording a settlement for someone else, and confirm/reject (AUTH_AND_PERMISSIONS matrix unchanged).
- Expenses are immutable apart from void: `PATCH` is deferred and users void and re-create instead, which keeps history simple and avoids OPEN Q5 (lock rule) for now.
- Settlements cannot overpay: the amount must be ≤ min(debtor owes, creditor is owed), re-checked inside the SERIALIZABLE confirm. Only `confirmed` settlements affect balances. Cancel is deferred.
- `GET /balances` adds `totals` and `currency` (calculated) for the Money page.
- `GET /expenses` returns the newest 500 without a cursor (shortcut; add a cursor when trips exceed this).
- Currency is the trip currency (OPEN Q3 kept as the single-currency assumption).

## D-033 — Phase 8a final itinerary: scope as shipped (2026-12-20)
**Status:** Accepted (implemented).
- `GET /trips/:tripId/final-itinerary` is composed in the API from the itinerary, confirmed destinations and polls. Nothing is stored.
- Planned items appear in day sections. Proposed items appear only as `proposed_item` warnings, which the page shows as the "Proposed (not confirmed)" appendix.
- Accommodation = confirmed destinations with category `accommodation`; a stay covers the nights from `startDate` until the night before `endDate`. Warnings: untimed planned items, nights without a stay (except the last day), stays without dates.
- Group decisions from polls are included as `decisions` (provenance `confirmed`), so the shared plan records what was agreed.
- JSON only; print/PDF is the browser's print with an A4 stylesheet. `legs` stays empty until Phase 6b.
- Shortcut: reads the first 100 confirmed destinations.

## D-034 — Phase 6 interactive map: routing and day feasibility (2026-12-21)
**Status:** Accepted (implemented).
- `GET /itinerary/legs` routes consecutive items that have a place, per day, with one OSRM `/route` call (driving), cached 30 days. Items without a place are listed but skipped in routing.
- No live traffic. Durations are typical road times and the UI says so. A traffic-aware router needs a paid/keyed provider and is deferred.
- Day feasibility (calculated, shared constants): a 14 h waking window (08:00–22:00). Activity time = end − start, else duration; untimed items are counted and reported. `overloaded` if activity + driving > 14 h or the drive makes you late for the next timed stop (`conflicts`); `tight` above 10 h; `unknown` when legs can't be routed.
- Router down → legs have null distance/time and the map draws dashed straight lines (MAPS doc rule: never invent durations).
- Trip "Map" tab: "Day routes" (numbered stops, road lines, animated flow, per-leg times, late-arrival warnings) and "Group ideas" (every non-rejected destination coloured by the member who suggested it, plus the widest straight-line spread). The spread is client-side display only.
- Deferred: walking mode, a persisted RouteCache table, marker clustering.

## D-035 — Phase 7 live co-planning: coarse change events + presence (2026-12-21)
**Status:** Accepted (implemented).
- Socket.IO (already approved in D-018) at path `/api/socket.io`, same origin as the REST API. Handshake: access token in `auth.token`, otherwise refused with `unauthorized`. `trip:join {tripId, view?}` checks active membership server-side every time. A socket follows one trip at a time.
- **One event type instead of the per-entity table:** `trip.changed {id, tripId, area, actorMemberId, occurredAt}`, where `area` ∈ `trip | members | destinations | itinerary | polls | money | budget`. Clients refetch that trip's queries. The doc's rule that "the fallback is always a refetch" makes per-entity payloads unnecessary until we patch the cache in place. Payloads carry no entity data, so nothing leaks that REST would hide.
- Emission is a route middleware (`broadcastWrites`) on the trip router. It sends only after a successful non-GET response, so always after commit, and a failed emit never fails the request. The AI assistant chat is private and never broadcast. Invitation accept emits `members` from its controller.
- Votes are sent with `actorMemberId: null`, so anonymous polls stay anonymous.
- Removed or departed members are evicted from the room on the next `members` change (`trip:evicted`).
- **Presence (FUTURE_ENHANCEMENTS #10, the "who's viewing" part):** `presence {tripId, members:[{memberId, view}]}` lists who has the trip open and on which tab. It is derived from connected sockets and never stored.
- UI: a "Live" pill and avatars of who's here in the trip header; bottom-left toasts ("Priya edited the itinerary · See it"); queries refetch automatically. On reconnect the client re-joins and refetches.
- Deferred: comments on items, typing indicators, `lastEventId` replay, the Redis adapter (only needed with more than one API instance; eviction walks local sockets).
