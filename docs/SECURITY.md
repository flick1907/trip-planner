# Security

| Area | Requirement |
|---|---|
| Passwords | argon2id; min length 10; check against common-password list (local list, no external call) [ASSUMPTION] |
| Sessions | See AUTH_AND_PERMISSIONS.md; refresh rotation + reuse detection; logout revokes session |
| Invitation tokens | 256-bit random, hashed at rest, expiry, max uses, revocable |
| Authorisation | Membership resolved server-side on every trip route; centralised permission table; cross-trip ids rejected |
| IDOR | UUIDs are not a control. Every repository method for trip-scoped data takes `tripId` and filters on it; tests assert 404 on cross-trip access for each endpoint |
| Validation | Zod on all bodies/params/queries; strict objects (reject unknown keys); length and range limits; money must be safe integers (`Number.isSafeInteger` or string→BigInt) |
| SQL injection | Prisma parameterisation only; raw SQL only via tagged `$queryRaw` templates; lint rule bans `$queryRawUnsafe` |
| XSS | React escaping; never `dangerouslySetInnerHTML` with user text; CSP header (default-src 'self'; connect-src for API + provider hosts; img-src tiles); sanitised Markdown if ever added |
| Rate limiting | Global (e.g., 300/min/IP), auth (10/15min/IP+email), invitation preview/accept, geocode search (per user, protects provider quota). Redis-backed store when scaled; in-memory in MVP single instance |
| CORS | Explicit origin allow-list from env; credentials only for allow-listed origin |
| Headers | helmet defaults, HSTS in production, `Referrer-Policy: strict-origin-when-cross-origin` |
| File uploads (post-MVP) | MIME sniffing (magic bytes) not extension; allow-list images/PDF; max 10 MB; random storage keys; no executable serving; private bucket + signed URLs short-lived; optional AV scan; strip EXIF location by default |
| Sensitive data | Hash passwords/tokens; never log tokens, cookies, passwords, full emails in error logs (mask); no PII in URLs; provider API keys server-side only (map tile key is public-scoped and domain-restricted) |
| Audit | Append-only AuditEvent for membership, role, decision, expense, settlement changes; app DB role lacks UPDATE/DELETE on it |
| Secrets | Env vars validated at boot, `.env` gitignored, `.env.example` lists names only; rotate on leak; separate dev/prod keys |
| Dependencies | `npm audit` + Dependabot in CI; lockfile committed |
| Privacy | Account deletion anonymises user but preserves expense integrity; export-my-data endpoint is post-MVP [OPEN] |
| Transport | TLS everywhere in production |
| Error exposure | No stack traces or SQL errors to clients; requestId for support |
