# Database Schema (PostgreSQL via Prisma)

Conventions: PK `id uuid`; `created_at/updated_at timestamptz`; money as `amount_minor bigint` + `currency char(3)`; enums as Postgres enums; soft-delete via `deleted_at` only where stated; trip-scoped tables carry `trip_id` and every FK to a trip-scoped parent is composite-checked in services (and by composite FKs where practical).

## ER diagram
```mermaid
erDiagram
  User ||--o{ TripMember : has
  Trip ||--o{ TripMember : has
  Trip ||--o{ TripInvitation : has
  Trip ||--o{ Destination : has
  Place ||--o{ Destination : located
  Trip ||--o{ ItineraryDay : has
  ItineraryDay ||--o{ ItineraryItem : has
  Destination ||--o{ ItineraryItem : referenced
  Trip ||--o{ Poll : has
  Poll ||--o{ PollOption : has
  PollOption ||--o{ Vote : receives
  User ||--o{ Vote : casts
  Poll ||--o| Decision : resolves
  Trip ||--|| Budget : has
  Budget ||--o{ BudgetCategory : has
  TripMember ||--o{ MemberBudgetEstimate : submits
  Trip ||--o{ Expense : has
  Expense ||--o{ ExpenseShare : splits
  TripMember ||--o{ ExpenseShare : owes
  Trip ||--o{ Settlement : has
  User ||--o{ Notification : receives
  Trip ||--o{ Attachment : has
  Trip ||--o{ AuditEvent : logs
```
`Poll→Decision` and `MemberBudgetEstimate` are additions to the suggested list (justified: confirmed-decision provenance; per-member budgets). `Budget`+`BudgetCategory` are kept; `Activity` is merged into `Destination` (category field) and `Place` is shared, reusable geo data.

## Entities

### User
Purpose: account. Fields: `id`, `email citext UNIQUE`, `password_hash text`, `display_name varchar(60)`, `avatar_url text?`, `email_verified_at?`, `locale`, `created_at`, `deleted_at?`. Index: unique(email). Rules: email lowercase; display_name 1–60.

### Session (refresh tokens)
`id`, `user_id FK`, `token_hash UNIQUE`, `family_id`, `expires_at`, `revoked_at?`, `user_agent`, `ip`. Index (user_id), (family_id).

### Trip
`id`, `name varchar(80)`, `description text?`, `start_date date`, `end_date date`, `currency char(3)`, `status enum(planning,confirmed,archived)`, `itinerary_edit_policy enum(members,admins) default members`, `created_by FK User`, `archived_at?`. CHECK `end_date >= start_date`; CHECK `end_date - start_date <= 90`. Index (status).

### TripMember
`id`, `trip_id FK`, `user_id FK`, `role enum(owner,admin,member)`, `status enum(active,left,removed)`, `joined_at`, `left_at?`. UNIQUE(trip_id,user_id). Partial UNIQUE index on `(trip_id) WHERE role='owner' AND status='active'` → exactly one active owner. Index (user_id,status). Rows are never deleted (financial history).

### TripInvitation
`id`, `trip_id`, `token_hash char(64) UNIQUE` (SHA-256 of token), `created_by_member_id`, `email?`, `role_on_join enum(admin,member) default member`, `expires_at`, `max_uses int?`, `use_count int default 0`, `status enum(pending,accepted,revoked,expired)`, `revoked_at?`. CHECK `use_count >= 0`, `max_uses IS NULL OR use_count <= max_uses`. Index (trip_id,status). Composite FK (created_by_member_id, trip_id) → TripMember(id, trip_id) so the creator belongs to the same trip.

### Place
Purpose: geographic reference, deduplicated per provider. `id`, `name`, `address text?`, `latitude numeric(9,6)`, `longitude numeric(9,6)`, `provider enum(osm_nominatim,geoapify,manual,…)`, `provider_place_id text?`, `source enum(external_api,user_provided)`, `raw jsonb?`, `fetched_at`. CHECK lat∈[-90,90], lng∈[-180,180]. UNIQUE(provider, provider_place_id) WHERE provider_place_id NOT NULL. Index GiST not required in MVP.

### Destination
`id`, `trip_id`, `place_id FK`, `title`, `category enum(accommodation,sightseeing,food,transport,activity,other)`, `description?`, `estimated_cost_minor bigint?`, `currency char(3)?`, `start_date?`, `end_date?`, `notes?`, `status enum(suggested,shortlisted,confirmed,rejected)`, `alternative_to_id FK Destination?`, `suggested_by_member_id`, `confirmed_by_member_id?`, `confirmed_at?`, `deleted_at?`. CHECK cost >= 0; end>=start. Index (trip_id,status), (trip_id,category).

### ItineraryDay
`id`, `trip_id`, `date date`, `day_number int`, `notes?`. UNIQUE(trip_id,date). CHECK enforced in service that date within trip range.

### ItineraryItem
`id`, `day_id FK`, `trip_id` (denormalised, for isolation queries), `destination_id FK?`, `place_id FK?`, `title`, `start_time time?`, `end_time time?`, `duration_minutes int?`, `position text` (fractional index, e.g. LexoRank), `estimated_cost_minor bigint?`, `include_in_budget bool default true`, `status enum(proposed,planned)`, `notes?`, `version int default 1`, `created_by_member_id`, `updated_by_member_id`, `deleted_at?`. UNIQUE(day_id, position) DEFERRABLE. CHECK end_time > start_time when both set. Index (day_id,position), (trip_id).
Implementation notes (migration `20261219030000_itinerary`): `start_time`/`end_time` stored as `varchar(5)` `HH:MM` with a CHECK (Prisma maps `time` to a full timestamp); `position` is `text COLLATE "C"`; the day/position uniqueness is a **partial unique index** `WHERE deleted_at IS NULL` (soft-deleted rows keep their key) rather than a deferrable constraint — moves update one row so deferral is unnecessary; composite FK `(day_id, trip_id) → itinerary_days(id, trip_id)` guarantees item/day trip agreement; item amounts use the trip currency (no item `currency` column, OPEN Q3).
Travel legs are **not stored**; they are computed/cached in `RouteCache`.

### RouteCache
`id`, `from_place_id`, `to_place_id`, `mode enum(driving,walking,cycling,transit?)`, `distance_m int`, `duration_s int`, `geometry jsonb (encoded polyline)`, `provider`, `fetched_at`, `expires_at`. UNIQUE(from,to,mode,provider). Source = external_api.

### Poll
`id`, `trip_id`, `type enum(destination,accommodation,activity,restaurant,other)`, `title`, `description?`, `deadline timestamptz?`, `results_visibility enum(live,after_close)`, `anonymous bool`, `status enum(open,closed,cancelled)`, `closed_at?`, `created_by_member_id`. Index (trip_id,status).

Expense / ExpenseShare / Settlement implemented 2026-12-20 (tables `expenses`, `expense_shares`, `settlements`; D-032). `weight` is `int?` (basis points for percent, integer weight for shares, null otherwise). The share-sum invariant is enforced by the deferred constraint trigger `expense_shares_sum` (SQLSTATE 23514) as well as in the service.

### PollOption
`id`, `poll_id`, `label`, `destination_id FK?`, `position int`. UNIQUE(poll_id,position). Option count 2–20 enforced in service.

### Vote
`id`, `poll_id`, `option_id`, `user_id`, `cast_at`, `changed_at?`. **UNIQUE(poll_id,user_id)** prevents duplicates. Composite FK (option_id,poll_id)→PollOption(id,poll_id) guarantees option belongs to poll (PollOption has UNIQUE(id,poll_id)). Voter must be active member (service + trigger-free check in tx).

### Decision
_Implementation (Phase 4):_ votes reference (option_id, poll_id) via a composite FK so a vote can't point at another poll's option; decisions likewise reference (chosen_option_id, poll_id); `polls.closed_at` records lazy deadline closure.
`id`, `poll_id UNIQUE`, `trip_id`, `chosen_option_id`, `decided_by_member_id`, `decided_at`, `rationale?`. Only owner/admin. Provenance = confirmed.

### AssistantMessage (D-028)
`assistant_messages`: id, trip_id → trips, user_id → users, role (`user`|`assistant`), content (CHECK length 1..8000), suggestions jsonb null, created_at. Index (user_id, created_at) for credit counting; (trip_id, user_id, created_at) for the thread. Private to the user; deleted with the trip.

### Budget / BudgetCategory / MemberBudgetEstimate
Budget: `id`, `trip_id UNIQUE`, `total_minor bigint?`, `currency`. BudgetCategory: `id`, `budget_id`, `category enum(accommodation,transport,activities,food,other)`, `planned_minor bigint` ; UNIQUE(budget_id,category). MemberBudgetEstimate: `id`, `trip_id`, `member_id UNIQUE`, `max_total_minor bigint`, `note?`, `origin_name?`, `origin_lat?`, `origin_lng?` (D-031; all-or-none CHECK), `updated_at`; UNIQUE(trip_id,member_id). Implemented 2026-12-20 (table `member_budget_estimates`). CHECKs ≥ 0. Planned spend is calculated, never stored.

### Expense
`id`, `trip_id`, `title`, `amount_minor bigint CHECK >0`, `currency char(3)` (= trip currency in MVP), `paid_by_member_id`, `split_mode enum(equal,exact,percent,shares)`, `expense_date date`, `category?`, `notes?`, `status enum(active,voided)`, `voided_at?`, `voided_by?`, `created_by_member_id`, `version int`. Index (trip_id,expense_date).

### ExpenseShare
`id`, `expense_id`, `member_id`, `share_minor bigint CHECK >=0`, `weight numeric?` (shares/percent input retained). UNIQUE(expense_id,member_id). Invariant (service + deferred constraint trigger recommended): `SUM(share_minor) = expense.amount_minor`.

### Settlement
`id`, `trip_id`, `from_member_id`, `to_member_id`, `amount_minor bigint CHECK >0`, `currency`, `status enum(pending,confirmed,rejected,cancelled)`, `created_by_member_id`, `confirmed_at?`, `note?`. CHECK from≠to. Index (trip_id,status).

### Notification
`id`, `user_id`, `trip_id?`, `type`, `payload jsonb`, `read_at?`, `created_at`. Index (user_id, read_at, created_at desc).

### Attachment
`id`, `trip_id`, `uploaded_by_member_id`, `storage_key`, `original_name`, `mime_type`, `size_bytes`, `sha256`, `scan_status`, `target_type?`, `target_id?`. Post-MVP.

### AuditEvent
Append-only (enforced by trigger, DECISIONS D-021). `id`, `trip_id?`, `actor_user_id?`, `action text` (e.g. `expense.create`), `entity_type`, `entity_id`, `before jsonb?`, `after jsonb?`, `request_id`, `created_at`. Index (trip_id,created_at).

## Physical names
Tables are snake_case plurals (`users`, `sessions`, `trips`, `trip_members`, `trip_invitations`, `audit_events`); enums snake_case (`trip_status`, `member_role`, …). CHECK constraints and partial indexes live in raw SQL migrations (D-004).

## Cross-cutting rules
- **Membership/permissions**: all access resolved through TripMember(status=active).
- **Isolation**: every trip-scoped query includes `trip_id = $ctx` AND membership; child lookups by id must also join/filter on trip_id (IDOR defence).
- **Archive over delete**: Trips archive; destinations/items soft-delete; expenses void; members `left/removed`; users anonymise (`deleted_at`, name → "Former member") while retaining expense rows.
- **Settlement calculations** derive from active expenses + confirmed settlements; no stored balances (optionally cached later).
- **Concurrent edits**: `version` optimistic lock on ItineraryItem, Expense, Destination; update `WHERE id=$ AND version=$`.
