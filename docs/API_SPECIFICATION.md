# API Specification (REST, v1)

Base: `/api/v1`. JSON, camelCase. Auth: `Authorization: Bearer <accessToken>` (see AUTH_AND_PERMISSIONS.md). Trip-scoped routes live under `/trips/:tripId/…`. Role key: **M** = any active member, **A** = admin or owner, **O** = owner, **Self** = owner of the record or A.

## Envelopes
Success: `{ "data": <object|array>, "meta"?: { "nextCursor": "…", "hasMore": true } }`
Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details"?: [{ "path": "amountMinor", "message": "…" }], "requestId": "…" } }`

Error codes: `VALIDATION_ERROR 400`, `UNAUTHENTICATED 401`, `FORBIDDEN 403`, `NOT_FOUND 404` (also for non-members), `CONFLICT 409`, `VERSION_CONFLICT 409` (includes `details.current`), `POLL_CLOSED 409`, `INVITATION_INVALID 410`, `RATE_LIMITED 429` (`Retry-After`), `PROVIDER_UNAVAILABLE 503`, `INTERNAL 500`.

## Pagination / filtering / sorting
Cursor pagination on lists that grow (`expenses`, `notifications`, `audit`, `destinations`): `?limit=25(max 100)&cursor=…`. Sort whitelist per endpoint (`?sort=-createdAt`). Filters are explicit query params (e.g. `?status=shortlisted&category=food`). Small collections (members, polls per trip, days) return full lists.

## Auth
| Method | Path | Auth | Body → Response |
|---|---|---|---|
| POST | /auth/register | none | `{email,password,displayName}` → `201 {user, accessToken}` + refresh cookie |
| POST | /auth/login | none | `{email,password}` → `{user, accessToken}` |
| POST | /auth/refresh | cookie | → `{accessToken}` (rotates refresh) |
| POST | /auth/logout | cookie | → `204` |
| POST | /auth/password/forgot, /reset | none | Phase 7 (needs email) |
| GET | /me | user | → `{user}` |
| PATCH | /me | user | `{displayName?,avatarUrl?,locale?}` |
| POST | /me/password | user | `{currentPassword,newPassword}` → `204` |
Validation: email RFC format ≤254; password 10–128 chars; displayName 1–60. Errors: `409 CONFLICT` email taken (generic message on login failure: `UNAUTHENTICATED`).

## Trips & members
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | /trips | user | `{name,description?,startDate,endDate,currency}` → `201 {trip, membership}` |
| GET | /trips | user | caller's trips; `?status=` |
| GET | /trips/:tripId | M | trip + my membership + counts |
| PATCH | /trips/:tripId | A | partial fields; `status` change planning↔confirmed |
| POST | /trips/:tripId/archive | O | |
| GET | /trips/:tripId/members | M | members with role/status |
| PATCH | /trips/:tripId/members/:memberId | A (role to admin: O) | `{role}`; cannot demote/promote owner here |
| DELETE | /trips/:tripId/members/:memberId | A or Self | removes/leaves → status `removed|left` |
| POST | /trips/:tripId/transfer-ownership | O | `{memberId}` |
| GET | /trips/:tripId/invitations | A | |
| POST | /trips/:tripId/invitations | A | `{expiresInDays?=7,maxUses?,roleOnJoin?,email?}` → `201 {invitation, url}` (**token shown once**) |
| DELETE | /trips/:tripId/invitations/:id | A | revoke |
| GET | /invitations/:token | none | preview `{tripName, organiserName, status}` (rate-limited) |
| POST | /invitations/:token/accept | user | → `{trip, membership, counts}`; errors `INVITATION_INVALID`, idempotent if already member |

Phase 2 response shapes (implemented):
- `TripWithMembership = {trip, membership, counts:{members}}` — returned by `POST /trips`, `GET /trips/:tripId`, accept; `GET /trips` returns an array of it (active memberships only, ordered by start date).
- `Trip = {id,name,description,startDate,endDate,currency,status,itineraryEditPolicy,archivedAt,createdAt}`; `Membership = {id,userId,role,status,joinedAt,leftAt}`; `Member = Membership + {displayName,avatarUrl}` (anonymised users show "Former member").
- `PATCH /trips/:tripId` accepts `{name?,description?,startDate?,endDate?,currency?,status?:planning|confirmed,itineraryEditPolicy?}` → `{trip}`; `POST /archive` → `{trip}`; `PATCH members/:id` → `{membership}`; `transfer-ownership` → `{previousOwner, newOwner}` (old owner becomes admin); `DELETE` endpoints → `204`.
- `Invitation = {id,roleOnJoin,email,expiresAt,maxUses,useCount,status,createdAt}` — never includes the token. Preview of an unusable token → `410 INVITATION_INVALID` (same shape for unknown/expired/revoked; message differs).
- Malformed (non-UUID) ids → `404`. See DECISIONS P-1…P-5 for proposed rules.

## Places & destinations
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | /places/search?q=&lat=&lng=&limit= | user | provider geocode; `{results:[{providerPlaceId,name,address,latitude,longitude,provider}], source:"external_api"}`; 503 `PROVIDER_UNAVAILABLE` → client offers manual pin |
| GET | /places/insights?name=&lat=&lng=&startDate=&endDate= | user | D-026 trip-timing estimate → `PlaceInsights {window, countryCode, holidays[]\|null, demand\|null, weather\|null, crowd{level,score}, price{low,high,level}, highlights[], image{url,sourceUrl}\|null, sources[], provenance:"calculated"}`. Each source fails independently (section becomes `null`); price is a relative multiple of a normal week, never an amount. Rate-limited with place search. |
| POST | /trips/:tripId/destinations | M | `{place:{provider,providerPlaceId?,name,address?,latitude,longitude}, title, category, description?, estimatedCostMinor?, startDate?, endDate?, notes?, alternativeToId?}` |
| GET | /trips/:tripId/destinations | M | filters `status`,`category`; cursor |
| PATCH | /trips/:tripId/destinations/:id | author or A | needs `version`; status→`confirmed` only A |
| DELETE | /trips/:tripId/destinations/:id | author or A | soft delete; blocked if in an open poll |
Manual pin sets `provider:"manual"` and `source:"user_provided"`.

## Itinerary
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | /trips/:tripId/itinerary | M | `{days:[{date,dayNumber,notes,items[]}], canEdit}` — every trip date is listed (day rows are created lazily); items ordered by `position`. `ItineraryItem = {id,date,title,destinationId,place\|null,startTime,endTime,durationMinutes,position,estimatedCostMinor,currency,includeInBudget,status,notes,version,createdByMemberId,updatedAt}`; `place` falls back to the destination's place. |
| POST | /trips/:tripId/itinerary/days/:date/items | M* | `{title,destinationId?,placeId?,startTime?,endTime?,durationMinutes?,estimatedCostMinor?,notes?,afterItemId?}` |
| PATCH | /trips/:tripId/itinerary/items/:itemId | M* | `{…fields, version}` → `VERSION_CONFLICT` if stale |
| POST | /trips/:tripId/itinerary/items/:itemId/move | M* | `{toDate, afterItemId?, beforeItemId?, version}` (reorder + day change; one endpoint) |
| DELETE | /trips/:tripId/itinerary/items/:itemId | M* | soft delete; `?version=` |
| GET | /trips/:tripId/itinerary/legs?date= | M | Implemented (D-034). `date` optional (omit = every day). `{days:[{date,dayNumber,stopIds,legs:[{fromItemId,toItemId,distanceM,durationS,mode:"driving",status:"ok"\|"no_route"\|"unavailable",source:"external_api"\|null}],geometry:[[lng,lat]]\|null,totals\|null,feasibility:{level:"ok"\|"tight"\|"overloaded"\|"unknown",activityMin,travelMin,untimedItems,conflicts:[{fromItemId,toItemId,lateByMin}],provenance:"calculated"}}],provider:"osrm"\|null,liveTraffic:false}`. Distances/times are null (never estimated) when the router is down. |
*Policy `itineraryEditPolicy`: `members` → M, `admins` → A; members then create items with `status:"proposed"` and may edit/move/delete only their own proposals; only editors set `status:"planned"`. Times are `HH:MM` 24h; dates outside the trip → 400; anchors not on the target day → 400.

## Polls
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | /trips/:tripId/polls | M (A if configured) | `{type,title,description?,deadline?,resultsVisibility,anonymous,options:[{label,destinationId?}]}` 2–20 options |
| GET | /trips/:tripId/polls | M | `?status=` ; results masked when `after_close` and open |
| GET | /trips/:tripId/polls/:pollId | M | options, `myVoteOptionId`, tallies if visible |
| PUT | /trips/:tripId/polls/:pollId/vote | M | `{optionId}` upsert; `POLL_CLOSED` after close/deadline |
| POST | /trips/:tripId/polls/:pollId/close | A or creator | |
| POST | /trips/:tripId/polls/:pollId/decision | A | `{chosenOptionId, rationale?}` on closed poll; confirms linked destination |
| DELETE | /trips/:tripId/polls/:pollId | A or creator | cancels (status `cancelled`) |

- Strict rules (D-027) fail with `VALIDATION_ERROR` (field-level `details`) for past dates/days, overlaps and bad deadlines, and `CONFLICT` when a trip date change would strand stops or dated destinations.

## Insights, recommendations & AI planner
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | /insights/dates?startDate=&endDate=&country= | user | Date tips: `{nights, weekendDays, holidays[], festive, tips[], provenance:"calculated"}` |
| GET | /recommendations?startDate=&endDate=&vibes=&limit= | user | D-029. `vibes` CSV (≤5) of `beach,mountains,snow,heritage,spiritual,nature,wildlife,adventure,desert,food,nightlife`; `limit` 1–20 (12). → `{items: RecommendedPlace[], …}` each with `score, image|null, season|null, weather|null, crowd, price{low,high}` (relative), `reasons[]`, `trend` (12 monthly demand ratios, Jan..Dec) \| null, `evidence{viewDays, weatherDays}`; response also has `considered` and `thresholds{minScore, minWeatherDays}`. Rate-limited with place search. |
| GET | /places/offbeat?name=&lat=&lng= | user | D-031 `{leader, spots[{title, description, latitude, longitude, distanceKm, views60d, shareOfLeader, image, url}], thresholds, provenance:'calculated'}`; empty when Wikipedia is unavailable |
| GET | /recommendations/brief?startDate=&endDate=&vibes= | user | Gemini summary `{headline, summary, picks[{id,why}], provenance:"ai_generated"}`; 503 `PROVIDER_UNAVAILABLE` when AI is off/failing. Cached 24h per dates+vibes. |
| GET | /trips/:tripId/assistant | M | Caller's private thread `{available, messages[], credits{limit,used,remaining,resetsAt}}` |
| POST | /trips/:tripId/assistant/messages | M | `{message}` 1–500 chars → `{messages:[user, assistant], credits}`. Assistant message may carry `suggestions[{title, dayNumber, startTime, endTime, notes}]`. 429 `RATE_LIMITED` when credits or the server budget are exhausted (`details.credits`); 503 when Gemini is unavailable (credit refunded). |

## Budget
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | /trips/:tripId/budget | M | `{totalMinor, categories[], plannedMinor (calculated), perPersonMinor (calculated), memberEstimates[]}` |
| PUT | /trips/:tripId/budget | A | `{totalMinor?, categories:[{category,plannedMinor}]}` |
| PUT | /trips/:tripId/budget/estimates/me | M | `{maxTotalMinor, note?, origin?: {name, latitude, longitude} \| null}` (origin omitted = unchanged, null = clear; D-031) → `MyPlan` |
| GET | /trips/:tripId/budget/estimates/me | M | Caller's own `MyPlan {maxTotalMinor, note, origin, updatedAt}` or `null` (D-031) |
| GET | /trips/:tripId/route-plan | M | D-031 `{asAdded, optimized\|null (savesHours, savesKm), getThere\|null, pace{days, stops, driveHoursPerDay, level, longLegs, nightsPerStop}\|null, budget{totalMinor, perDayMinor, transport:null, faresConnected:false}\|null, origin, source:'osrm'\|'straight_line', provenance:'calculated'}` over non-rejected, non-food/transport destinations (max 9) |

## Expenses & settlements
| Method | Path | Role | Notes |
|---|---|---|---|
| POST | /trips/:tripId/expenses | M | `{title,amountMinor,paidByMemberId,splitMode,expenseDate,participants:[{memberId,value?}],category?,notes?}` → expense with computed shares. `value`: exact minor units, percent (basis points), or weight |
| GET | /trips/:tripId/expenses | M | cursor; `?memberId=&category=&from=&to=&status=` |
| PATCH | /trips/:tripId/expenses/:id | creator, payer or A | needs `version`; blocked (409) if related settlement confirmed |
| POST | /trips/:tripId/expenses/:id/void | creator or A | |
| GET | /trips/:tripId/balances | M | `{balances:[{memberId,netMinor}], suggestedTransfers:[{fromMemberId,toMemberId,amountMinor}], calculated:true}` |
| POST | /trips/:tripId/settlements | M (from = self or A) | `{fromMemberId,toMemberId,amountMinor,note?}` → `pending` |
| POST | /trips/:tripId/settlements/:id/confirm | receiver or A | |
| POST | /trips/:tripId/settlements/:id/reject | receiver or A | |
| GET | /trips/:tripId/settlements | M | history |

**Implemented 2026-12-20 (D-032):** POST/GET expenses, void, balances, settlements create/list/confirm/reject. `GET /balances` also returns `totals {spentMinor, byCategory (incl. `uncategorised`), myShareMinor, myPaidMinor}` and `currency`. Deferred: `PATCH` expense (void and re-create instead), cursor and filters other than `?status=` on `GET /expenses` (returns the newest 500), settlement cancel. Overpaying settlements (above what the debtor owes or the creditor is owed) → 409.

## Notifications & audit
`GET /notifications?cursor`, `POST /notifications/:id/read`, `POST /notifications/read-all`. `GET /trips/:tripId/audit` (A, cursor).

## Final itinerary
`GET /trips/:tripId/final-itinerary` (M) → composed document: `{trip, days:[{date,dayNumber,items[{…,status}],accommodation[],legs[]}], totals:{estimatedMinor, provenance:"calculated"}, warnings[]}` using only `planned/confirmed` data; `proposed` items excluded (listed under `warnings`). `?format=html|json`; print/PDF is client print in MVP, server PDF is post-MVP [OPEN].

**Implemented 2026-12-20 (D-033):** JSON only (no `?format=html`, the web page prints). Response: `{trip, days:[{date,dayNumber,notes,items (planned only),accommodation (confirmed stays covering that night),legs:[] }], accommodation, decisions:[{pollId,title,choice,rationale,decidedAt,provenance:"confirmed"}], totals:{estimatedMinor,currency,provenance:"calculated"}, warnings:[{kind:"proposed_item"|"no_time"|"no_stay"|"undated_stay",…}], generatedAt}`. Estimated total = confirmed stays plus planned items in the budget (an item linked to a confirmed stay is not counted twice). `legs` stays empty until Phase 6b routing.

## Example: create expense
```http
POST /api/v1/trips/9b1e…/expenses
{ "title":"Dinner","amountMinor":300001,"paidByMemberId":"m1","splitMode":"equal",
  "expenseDate":"2027-03-14","participants":[{"memberId":"m1"},{"memberId":"m2"},{"memberId":"m3"}] }
→ 201 { "data": { "id":"…","shares":[{"memberId":"m1","shareMinor":100001},{"memberId":"m2","shareMinor":100000},{"memberId":"m3","shareMinor":100000}],"version":1 } }
```
(Remainder-distribution rule: see EXPENSE_AND_SETTLEMENT_LOGIC.md.)
