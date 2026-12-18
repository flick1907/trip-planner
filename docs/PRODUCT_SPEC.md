# Product Specification

## 1. Problem
Groups of 5–6 friends planning trips lose decisions in chat, disagree on budget, cannot see what was finally chosen, and struggle to settle shared costs. RENDEZVOUS is one workspace for the whole flow.

## 2. Users
- **Organiser** (owner): creates trip, invites, confirms decisions.
- **Participant** (member): suggests, votes, edits itinerary, logs expenses.
- **Viewer-by-link**: not supported in MVP (all access requires an account + membership). [ASSUMPTION]

## 3. Data provenance rule
Every domain value carries one of: **user_provided** (typed by a member), **external_api** (geocoder/router), **calculated** (budget totals, balances), **confirmed** (a Decision recorded by owner/admin). UI labels these distinctly; estimates are never shown as bookings.

## 4. Feature specification

### A. Trips & membership
- Trip fields: name (1–80), description (≤2000), start/end date (end ≥ start, ≤ 90 days [ASSUMPTION]), base currency (ISO 4217), status `planning|confirmed|archived`.
- Roles: owner (exactly one), admin, member. Owner can transfer ownership; owner cannot leave without transferring.
- Invitations: link with random 256-bit token, stored hashed, expiry (default 7 days), optional max uses, revocable. Optional email invite (Phase 7). Statuses: `pending|accepted|revoked|expired`.
- Members can leave; their historical votes/expenses remain (member status `left`).
- Permissions: see AUTH_AND_PERMISSIONS.md matrix.

### B. Destinations & activities
- A **Destination** is a trip-scoped suggestion referencing a **Place** (name, address, lat, lng, provider, providerPlaceId) with category (`accommodation|sightseeing|food|transport|activity|other`), description, estimated cost (minor units + currency), optional date range, notes.
- Places come from geocoder search or **manual pin placement** (provenance `user_provided`). No seeded records.
- Alternatives: a destination may set `alternativeToId` to group competing options.
- Status: `suggested → shortlisted → confirmed | rejected`. Only owner/admin (or a closed-poll decision) may set `confirmed`.

### C. Itinerary
- One **ItineraryDay** per date in the trip range (created lazily). **ItineraryItem**: title, optional destination ref, start/end time (local time-of-day), duration estimate, position (fractional rank), notes, estimated cost, status `proposed|planned`.
- Add/edit/delete/reorder; members may *propose*, editors (all members by default; configurable `itineraryEditPolicy: members|admins`) apply.
- Concurrency: optimistic locking via `version`; see REALTIME_COLLABORATION.md.
- Change history via AuditEvent.
- Empty state: "No days planned yet" with CTA to add first item or pull from confirmed destinations.

### D. Polls & decisions
- Poll: title, type (`destination|accommodation|activity|restaurant|other`), options (2–20), single-choice, optional deadline, `resultsVisibility: live|after_close`, `anonymous` boolean.
- One vote per member per poll (DB unique); change allowed until closed.
- Close: automatic at deadline (job) or manually by owner/admin. Closed poll shows result + ties.
- **Decision**: after close, owner/admin picks the winning option (default suggestion: top option) → sets linked destination to `confirmed`. Ties must be resolved by a human. Vote result ≠ booking.
- Distinction in UI: *Suggestion* (sage outline), *Voted* (poll result badge), *Confirmed* (filled badge).

### E. Budget
- Trip budget total (minor units). Per-category planned amounts. Members may submit a personal estimate/limit (`MemberBudgetEstimate`).
- Planned spend is **calculated** from itinerary items/destinations with estimated cost marked included. Shows planned vs budget, per-person (÷ active members) and variance.
- Per-person contributions can differ (members' declared max); shown as a comparison, not enforced.

### F. Expenses & settlements
See EXPENSE_AND_SETTLEMENT_LOGIC.md. Equal, exact-amount, percentage and share-weight splits; participants subset; payer; balances; suggested settlement transfers (minimised); settlements recorded as `pending → confirmed` (receiver confirms). No real payments processed.
Expenses are voided, never hard-deleted, once any settlement exists.

### G. Map
2D MapLibre map: markers for destinations and itinerary items, colour by category/day, day filter, selection sync with list, routes between consecutive items in a day when router returns data, distance/duration labelled "estimate (provider)". Mobile: bottom sheet detail. See MAPS_AND_EXTERNAL_INTEGRATIONS.md.

### H. Final itinerary
Read-only generated view from **confirmed/planned** data: per day timeline, accommodation, travel legs (if available), notes, estimated costs (labelled). Print stylesheet + PDF export (browser print in MVP; server PDF later). Shareable only to members in MVP; public read-only link is a future option.

## 5. MVP (smallest complete valuable product)
Phases 1–5 plus a minimal map (markers + selection, no routing) and basic final itinerary print view:
auth, trips, invite links, destinations (with geocoding), itinerary editing with optimistic locking, polls + decisions, expenses + settlements. Real-time, email, attachments, routing, and notifications are post-MVP (Phases 6–8). [ASSUMPTION: confirm in DECISIONS Open Q1]

## 6. Non-goals (MVP)
Real payments, booking integration, 3D map, AI assistant, native apps, offline mode, multi-currency conversion (expenses in trip currency only; see Open Q3).

## 7. Success criteria
A group of 6 can create a trip, agree on a destination via poll, build a 5-day itinerary, record shared expenses, settle up, and print the itinerary without leaving the app.
