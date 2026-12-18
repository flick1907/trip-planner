import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { keyBetween } from './ordering.js';

describe('keyBetween', () => {
  it('basic cases', () => {
    const first = keyBetween(null, null);
    const before = keyBetween(null, first);
    const after = keyBetween(first, null);
    expect(before < first && first < after).toBe(true);
    expect(() => keyBetween('b', 'a')).toThrow();
    expect(() => keyBetween('a0', null)).toThrow(); // trailing zero is invalid
  });

  it('adjacent keys still have room', () => {
    const k = keyBetween('a', 'b');
    expect('a' < k && k < 'b').toBe(true);
    const k2 = keyBetween('a', 'a1');
    expect('a' < k2 && k2 < 'a1').toBe(true);
  });

  it('any sequence of inserts keeps a strict, unique order (property)', () =>
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 200 }), (positions) => {
        const list: string[] = [];
        for (const p of positions) {
          const i = p % (list.length + 1);
          list.splice(i, 0, keyBetween(list[i - 1] ?? null, list[i] ?? null));
        }
        for (let i = 1; i < list.length; i++) expect(list[i - 1]! < list[i]!).toBe(true);
        expect(list.every((k) => /^[0-9A-Za-z]*[1-9A-Za-z]$/.test(k))).toBe(true);
      }),
    ));

  it('repeated inserts at the front stay short-ish', () => {
    let k = keyBetween(null, null);
    for (let i = 0; i < 1000; i++) k = keyBetween(null, k);
    expect(k.length).toBeLessThan(200);
  });
});
