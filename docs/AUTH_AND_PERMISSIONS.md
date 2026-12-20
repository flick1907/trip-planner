# Authentication & Permissions

## Authentication
- Passwords: **argon2id** (memory 19 MiB, t=2, p=1 minimum; tune to ~250 ms). Never log or return hashes. [`argon2` dependency; bcrypt acceptable fallback if native build issues — DECISIONS D-008]
- Tokens: short-lived **access JWT** (15 min, in memory on the client) + **opaque refresh token** (30 days) in `HttpOnly; Secure; SameSite=Lax` cookie scoped to `/api/v1/auth`. Refresh tokens are hashed in `Session`, **rotated on use** with reuse detection (reuse revokes the whole `family_id`).
- JWT claims: `sub` (userId), `iat`, `exp`. **No roles in the token**; trip roles are looked up per request.
- CSRF: refresh/logout endpoints require `SameSite` cookie plus custom header `X-Requested-With`; all other endpoints use Bearer header (not cookie) so are not CSRF-exposed.
- Login throttling: per-IP and per-email limits; generic failure message; constant-time compare.
- Email verification & password reset: Phase 7 (requires email provider). Until then `emailVerifiedAt` unused. [ASSUMPTION]

## Invitation tokens
32 random bytes (`crypto.randomBytes`), base64url; only SHA-256 stored. Single display at creation. Validation checks status, expiry, `use_count < max_uses`. Accept runs in a transaction with row lock. Preview endpoint reveals only trip name + organiser name, and is rate limited; invalid, expired and revoked tokens return identical response timing/shape except status text.

## Trip authorisation
Middleware `tripContext(tripId)`: finds `TripMember(trip,user,status=active)`; absent → **404**. Handlers call `can(member, action, resource?)` from one permission table (`permissions.ts`) — no ad-hoc role checks.

## Permission matrix
| Action | Member | Admin | Owner |
|---|:-:|:-:|:-:|
| View trip data | ✓ | ✓ | ✓ |
| Edit trip details/status | | ✓ | ✓ |
| Archive trip / transfer ownership | | | ✓ |
| Create/revoke invitations | | ✓ | ✓ |
| Change roles (promote to admin) | | | ✓ |
| Remove member (non-admin) | | ✓ | ✓ |
| Remove admin | | | ✓ |
| Leave trip | ✓ | ✓ | after transfer |
| Suggest destination / edit own | ✓ | ✓ | ✓ |
| Edit/confirm others' destinations | | ✓ | ✓ |
| Edit itinerary | per policy (`members` policy ✓; `admins` policy: propose only, edit own proposals) | ✓ | ✓ |
| Create poll | ✓ (configurable) | ✓ | ✓ |
| Vote | ✓ | ✓ | ✓ |
| Use AI Planner (D-028) | ✓ (own private thread, credit-limited) | ✓ | ✓ |
| Close poll / record decision | creator (close only) | ✓ | ✓ |
| Set budget total/categories | | ✓ | ✓ |
| Own budget estimate | ✓ | ✓ | ✓ |
| Create expense | ✓ | ✓ | ✓ |
| Edit/void expense | own created | ✓ | ✓ |
| Record settlement | from-self | ✓ | ✓ |
| Confirm settlement | receiver | ✓ | ✓ |
| *(implementation key for the organiser column of the four expense rows above: `expense.manage`, D-032)* | | | |
| View audit log | | ✓ | ✓ |

## Rules
- Role changes and removals recorded in AuditEvent.
- A member who `left/removed` loses all access immediately (socket rooms force-left).
- Access to child resources by id always re-checks `trip_id` equals the context trip.
- Ownership: exactly one active owner (DB partial unique index).
