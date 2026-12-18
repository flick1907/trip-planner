import { describe, expect, it } from 'vitest';
import { newOpaqueToken, sha256, signAccessToken, verifyAccessToken } from './tokens.js';
import { uuidv7 } from './id.js';

describe('tokens', () => {
  it('round-trips access token subject', async () => {
    expect(await verifyAccessToken(await signAccessToken('u1'))).toBe('u1');
  });
  it('rejects tampered token', async () => {
    const t = await signAccessToken('u1');
    expect(await verifyAccessToken(t.slice(0, -2) + 'xx')).toBeNull();
  });
  it('opaque tokens are 256-bit and hash to 64 hex', () => {
    const t = newOpaqueToken();
    expect(Buffer.from(t, 'base64url')).toHaveLength(32);
    expect(sha256(t)).toMatch(/^[0-9a-f]{64}$/);
  });
  it('uuidv7 has version 7 and sorts by time', async () => {
    const a = uuidv7();
    await new Promise((r) => setTimeout(r, 2));
    const b = uuidv7();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});
