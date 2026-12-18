import argon2 from 'argon2';
import { AppError } from './errors.js';

// AUTH_AND_PERMISSIONS.md: argon2id, ≥19 MiB, t=2, p=1.
const OPTS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (pw: string) => argon2.hash(pw, OPTS);
export const verifyPassword = (hash: string, pw: string) =>
  argon2.verify(hash, pw).catch(() => false);

// Burned on unknown-email logins so timing matches a real verify.
const dummyHash = hashPassword('not-a-real-password-placeholder');
export const burnVerify = async (pw: string) => void (await verifyPassword(await dummyHash, pw));

// shortcut: tiny local list (SECURITY.md [ASSUMPTION]); swap for a 10k-entry file if needed.
const COMMON = new Set([
  'password123',
  'password1234',
  '1234567890',
  '12345678910',
  'qwertyuiop',
  'qwerty1234',
  'iloveyou123',
  'administrator',
  'letmein123',
  'welcome123',
  'passw0rd123',
  '1q2w3e4r5t',
  'aaaaaaaaaa',
  '0123456789',
  'football123',
  'baseball123',
  'princess123',
  'sunshine123',
]);
export function assertNotCommon(pw: string) {
  if (COMMON.has(pw.toLowerCase()))
    throw new AppError('VALIDATION_ERROR', 'Password is too common', [
      { path: 'password', message: 'Choose a less common password' },
    ]);
}
