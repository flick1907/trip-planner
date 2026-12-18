/**
 * Fractional ordering keys (DECISIONS D-010): a key strictly between two neighbours, so a
 * reorder touches one row. Base-62 digits in ASCII order; keys never end in '0', so there is
 * always room between any two. The DB column must sort bytewise (`COLLATE "C"`).
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;
const VALID = /^[0-9A-Za-z]*[1-9A-Za-z]$/;

function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]!) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]!) : BASE;
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)]!;
  if (b !== null && b.length > 1) return b[0]!;
  return DIGITS[da]! + midpoint(a.slice(1), null);
}

/** Key strictly between `before` and `after` (null = open end). */
export function keyBetween(before: string | null, after: string | null): string {
  if (before !== null && !VALID.test(before)) throw new Error(`Invalid order key: ${before}`);
  if (after !== null && !VALID.test(after)) throw new Error(`Invalid order key: ${after}`);
  if (before !== null && after !== null && before >= after)
    throw new Error('Order keys out of order');
  return midpoint(before ?? '', after);
}
