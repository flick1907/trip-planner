import { describe, expect, it } from 'vitest';
import { registerSchema } from './auth.js';

const valid = { email: ' Ada@Example.COM ', password: 'correct horse', displayName: 'Ada' };

describe('registerSchema', () => {
  it('normalises email', () => {
    expect(registerSchema.parse(valid).email).toBe('ada@example.com');
  });
  it.each([
    ['short password', { password: 'short' }],
    ['long password', { password: 'x'.repeat(129) }],
    ['empty name', { displayName: '  ' }],
    ['long name', { displayName: 'x'.repeat(61) }],
    ['bad email', { email: 'nope' }],
    ['unknown key', { role: 'owner' }],
  ])('rejects %s', (_, patch) => {
    expect(registerSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});
