# UI/UX Guidelines

## Principles
1. The **trip workspace** is the product's centre; everything else is a doorway to it.
2. Task-shaped layouts, not a uniform grid of cards: itinerary = vertical timeline; voting = focused decision cards; money = ledger + summary; map = full-bleed with panel.
3. Show provenance and state plainly (Suggested / Voted / Confirmed; estimate vs. external data).
4. Plain language for non-technical groups ("Who's in?", "Settle up").
5. Every screen defines empty, loading, error, and success states.
6. Restraint: no decorative charts. A chart appears only when it answers a question (budget vs planned bar).

## Information architecture
```
/                      Landing
/login /signup
/trips                 Dashboard
/trips/new
/join/:token
/trips/:id             Workspace shell
   /overview  /discover  /itinerary  /decisions  /money  /map  /members  /final
/settings              Profile & settings
```

## Screens
1. **Landing** — editorial hero (serif headline, primary + secondary CTA, travel photo with a small workspace card), interactive workspace preview (itinerary + synced map, poll, budget tabs), 3-step "how it works", alternating feature rows, closing CTA, footer. Previews use illustrative sample data that is always labelled "Preview · sample data" and never leaves the landing page (DECISIONS D-023). Replace with real screenshots once the product exists.
2. **Auth** — centred 400px form, minimal, inline validation, password reveal; error states generic for login.
3. **Dashboard** — list of trips (name, dates, member avatars, next decision/open poll count). Empty: "Plan your first trip". Section "Invitations/joined".
4. **Create trip** — single-page form (name, dates, currency, description); after create → overview with "Invite your group" prompt.
5. **Workspace shell** — trip header (name, dates, member avatars, status), nav tabs/side nav, global "+ Add" (destination, poll, expense).
6. **Overview** — "what needs attention": open polls with deadlines, unconfirmed shortlist, budget status, next unscheduled day, recent activity (from audit). Not a widget grid; a prioritised vertical feed with a compact summary strip.
7. **Discover/Suggestions** — search box + map side panel; results with "Suggest to group"; list of suggestions grouped by category with status badges, alternatives grouped; "Create poll from selected".
8. **Itinerary** — day rail (dates, day numbers) + timeline of items; drag handle + menu; inline time editing; leg connectors ("12 km · ~25 min · estimate") when available; conflict banner; "Proposed" items visually distinct; mobile: day-swiper.
9. **Decisions** — poll list (Open/Closed/Decided), poll page with options, radio vote, deadline countdown, results per visibility setting, "Record decision" for admins with explicit confirm text "This does not book anything."
10. **Money** — two tabs: *Budget* (total vs planned bar, categories, per-person, member estimates) and *Expenses* (ledger, add expense drawer with split preview, "Settle up" panel showing suggested transfers and settlement history).
11. **Map** — full-width map, left list panel (desktop) / bottom sheet (mobile), day/category chips, place detail panel, routes toggle.
12. **Members** — list with role, status, invitation management (copy link, expiry, revoke), role change menu.
13. **Final itinerary** — clean document layout (reading width), print stylesheet (A4), day sections, "Proposed (not confirmed)" appendix; Print / Download actions.
14. **Profile/Settings** — name, avatar, password, sessions list, locale, delete account.

## Patterns
- Destructive actions: confirm dialog stating consequence; archive preferred over delete.
- Forms: validate on blur + submit; keep user input on server error; focus first invalid field.
- Optimistic UI for votes and reorder; rollback with toast on failure.
- Realtime updates: subtle "Updated" highlight (background fade 1.2s), never move content under the cursor.
- Unsaved-changes guard only on long forms.
- Mobile: bottom tab bar, 44px targets, sheets over modals, no hover-only affordances.
