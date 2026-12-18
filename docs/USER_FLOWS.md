# User Flows

## F1. Sign up → first trip
```mermaid
flowchart TD
  A[Landing] --> B[Sign up] --> C[Dashboard empty state]
  C --> D[Create trip: name, dates, currency] --> E[Trip overview]
  E --> F[Copy invite link]
```
Empty dashboard: single focused CTA "Plan your first trip".

## F2. Join via invitation
```mermaid
flowchart TD
  L[Open /join/:token] --> V{Token valid?}
  V -- no --> X[Expired/revoked page with owner contact hint]
  V -- yes --> S{Signed in?}
  S -- no --> U[Sign in/up, return to token] --> J
  S -- yes --> J[Preview trip name + organiser] --> K[Join] --> W[Trip workspace]
```
Edge: already a member → go to workspace. Token is consumed (use count++) only on successful join.

## F3. Decide a destination
Suggest places (search or pin) → shortlist → owner/admin creates poll from shortlisted options → members vote (changeable) → deadline/manual close → owner/admin records Decision → destination `confirmed`, overview updates.

## F4. Build itinerary
Open day → add item (from confirmed/shortlisted destinations or free text + place) → set time/duration → drag to reorder → conflict banner if another member changed the same item (version mismatch) with "Keep mine / Use theirs" options → map highlights the item.

## F5. Track expenses
Add expense (title, amount, payer, participants, split mode) → balances update → "Settle up" shows suggested transfers → payer marks sent → receiver confirms → history updated.

## F6. Final itinerary
Generate view → review warnings (items without time, unconfirmed items listed as "Proposed") → print/export.

## F7. Leave trip
Member leaves → blocked if they hold unsettled balance (warning, owner may override by marking "left with balance" — [OPEN]). Owner must transfer ownership first.

## Failure/empty states (all flows)
Geocoder down → manual pin entry with banner; routing down → straight-line markers, no durations; network lost → retry toast, queries stale-while-revalidate; 403 → "You don't have access to this trip"; 404 for non-members (no existence leak).
