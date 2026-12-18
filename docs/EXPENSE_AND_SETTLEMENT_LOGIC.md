# Expense & Settlement Logic

## Money representation
- Integer **minor units** (`bigint` in DB; `bigint`/branded `Minor` type in code; API sends/receives JSON **integers** for amounts that fit safe-integer range, max enforced 10^12 minor units, otherwise reject). Never `number` arithmetic on fractions, never floats.
- Currency: ISO 4217 code; the minor-unit exponent comes from a table (`USD 2, JPY 0, KWD 3`, `INR 2`). UI converts decimal input string → minor units by string parsing, not `parseFloat * 100`.
- MVP: all expenses are in the trip currency. Multi-currency/FX is out of scope [OPEN Q3].

## Split modes (all produce `ExpenseShare.share_minor` summing exactly to `amount_minor`)
1. **equal**: `base = floor(amount / n)`, `r = amount mod n`. Participants are sorted by a **stable deterministic order** (memberId ascending); the first `r` get `base+1`. 
2. **exact**: client provides minor units per participant; server requires `sum == amount`, else 400.
3. **percent**: input in basis points (10000 = 100%); require sum 10000. Compute `floor(amount*bp/10000)`; distribute leftover minor units by largest fractional remainder, ties by memberId.
4. **shares** (weights): same largest-remainder method using integer weights.
Participants must be active-or-historical members of the trip and unique; payer need not be a participant.

Pure function: `computeShares(amountMinor, mode, participants) → Share[]` in `packages/shared` (used for preview in UI and authoritative on server).

## Balances
For each active expense, `net[payer] += amount`; for each share, `net[member] -= share`. For each **confirmed** settlement from A to B of x: `net[A] += x; net[B] -= x`. Positive net = is owed; negative = owes. Invariant: `sum(net) == 0` (asserted in code and tests). Voided expenses and non-confirmed settlements are excluded. Balances are always derived, never stored.

## Suggested transfers (who owes whom)
Greedy minimisation: sort creditors and debtors by amount desc; repeatedly match largest debtor with largest creditor, transfer `min(owed, debt)`; ≤ n−1 transfers. Deterministic ties by memberId. Marked `calculated`. (Optimal minimum-transfer is NP-hard; greedy is adequate for ≤ ~12 members.)

## Per-pair view
UI may also show pairwise "A owes B" derived from raw shares for transparency; this is informational and may differ from suggested transfers (explained in UI copy).

## Settlement lifecycle
`pending` (payer records "I paid you") → `confirmed` (receiver confirms; or admin on behalf) | `rejected` | `cancelled` (by creator while pending). Only `confirmed` affects balances. **Partially settled**: a trip-level or pair-level status derived by comparing confirmed settlements with suggested amounts: `unsettled` (no confirmed), `partial` (0 < confirmed < owed), `settled` (net 0 within member). Settlement amount may be less than the owed amount; may not exceed it by more than 0 (reject overpay) [ASSUMPTION].

## Editing history
- Expenses are editable until any **confirmed** settlement exists in the trip involving participants of that expense; afterwards only voiding-with-reversal or a new adjusting expense. [ASSUMPTION; simpler rule: lock all expense edits older than the latest confirmed settlement — OPEN Q5]
- Edits increment `version`, write AuditEvent with before/after.
- Void sets `status=voided`; rows retained.
- A member who left with a non-zero balance remains in balance calculations.

## Concurrency
Expense create/update and settlement confirm run in a transaction; settlement confirm re-computes balances inside the tx (SERIALIZABLE) to reject confirmations that would overpay.

## Edge cases to test
Amount not divisible (1 minor unit over 3); 0-decimal currency; single participant; payer not participant; percent rounding (33.33/33.33/33.34); weights with large ratios; participant removed after expense; voided expense after settlement; overpay attempt; max amount; net sum always zero; deterministic output across repeated runs.
