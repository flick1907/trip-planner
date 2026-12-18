# RENDEZVOUS Documentation Index

Read in this order for a full picture; otherwise jump via the table in `/CLAUDE.md`.

1. PRODUCT_SPEC.md — scope, features, MVP definition
2. USER_FLOWS.md — end-to-end journeys
3. SYSTEM_ARCHITECTURE.md — modules, request flow, errors, transactions, jobs
4. DATABASE_SCHEMA.md — entities, constraints, ER diagram
5. API_SPECIFICATION.md — REST contracts
6. AUTH_AND_PERMISSIONS.md · SECURITY.md
7. EXPENSE_AND_SETTLEMENT_LOGIC.md
8. MAPS_AND_EXTERNAL_INTEGRATIONS.md
9. REALTIME_COLLABORATION.md
10. UI_UX_GUIDELINES.md · DESIGN_SYSTEM.md
11. DEVELOPMENT_ROADMAP.md · IMPLEMENTATION_PLAN.md · TESTING_STRATEGY.md
12. FUTURE_ENHANCEMENTS.md · DECISIONS.md

## Terminology (used identically everywhere)
- **Trip**: the top-level workspace. **Member**: a user's membership in a trip (`TripMember`), role `owner|admin|member`.
- **Place**: a geographic point (name, address, lat/lng, provider ref). **Idea**: a place/activity suggested to a trip (`Destination` record, status `suggested`).
- **Poll / Option / Vote**. A poll closes to a **result**; an owner/admin then records a **Decision** (`confirmed`).
- **Itinerary item**: scheduled entry on an **Itinerary day**.
- **Expense / Share / Settlement**. **Minor units**: integer smallest currency unit.
- **Provenance**: `user_provided | external_api | calculated | confirmed`.

## Status legend
`[ASSUMPTION]` = assumed, revisit. `[OPEN]` = needs product-owner input (collected in DECISIONS.md §Open).
