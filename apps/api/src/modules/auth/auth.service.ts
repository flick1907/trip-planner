import type { AuthResponse, LoginInput, RegisterInput } from '@rendezvous/shared';
import { db, type Tx } from '../../lib/db.js';
import { AppError, unauthenticated } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { logger } from '../../lib/logger.js';
import { assertNotCommon, burnVerify, hashPassword, verifyPassword } from '../../lib/password.js';
import { REFRESH_TTL_MS, newOpaqueToken, sha256, signAccessToken } from '../../lib/tokens.js';
import { toUserDto, usersService } from '../users/users.service.js';
import { authRepository as repo } from './auth.repository.js';

export type ClientMeta = { userAgent: string | null; ip: string | null };
type Issued = { accessToken: string; refreshToken: string };

async function issueSession(userId: string, familyId: string, meta: ClientMeta, tx?: Tx) {
  const refreshToken = newOpaqueToken();
  await repo.createSession(
    {
      id: uuidv7(),
      userId,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      ...meta,
    },
    tx,
  );
  return { refreshToken, accessToken: await signAccessToken(userId) };
}

export const authService = {
  async register(input: RegisterInput, meta: ClientMeta): Promise<AuthResponse & Issued> {
    assertNotCommon(input.password);
    if (await usersService.findForLogin(input.email))
      throw new AppError('CONFLICT', 'An account with this email already exists');
    const passwordHash = await hashPassword(input.password);
    // Unique-email race falls through to P2002 → CONFLICT.
    return db.$transaction(async (tx) => {
      const user = await usersService.create(
        { email: input.email, passwordHash, displayName: input.displayName },
        tx,
      );
      return { user: toUserDto(user), ...(await issueSession(user.id, uuidv7(), meta, tx)) };
    });
  },

  async login(input: LoginInput, meta: ClientMeta): Promise<AuthResponse & Issued> {
    const user = await usersService.findForLogin(input.email);
    if (!user) {
      await burnVerify(input.password);
      throw new AppError('UNAUTHENTICATED', 'Email or password is incorrect');
    }
    if (!(await verifyPassword(user.passwordHash, input.password)))
      throw new AppError('UNAUTHENTICATED', 'Email or password is incorrect');
    return { user: toUserDto(user), ...(await issueSession(user.id, uuidv7(), meta)) };
  },

  /** Rotate: old token is revoked; presenting a revoked token revokes the whole family. */
  async refresh(token: string | undefined, meta: ClientMeta): Promise<Issued> {
    if (!token) throw unauthenticated();
    const session = await repo.findSessionByHash(sha256(token));
    if (!session) throw unauthenticated();
    if (session.revokedAt || !(await repo.revokeIfActive(session.id))) {
      await repo.revokeFamily(session.familyId);
      logger.warn({ userId: session.userId, familyId: session.familyId }, 'refresh token reuse');
      throw unauthenticated();
    }
    if (session.expiresAt <= new Date()) throw unauthenticated();
    await usersService.requireUser(session.userId);
    return issueSession(session.userId, session.familyId, meta);
  },

  async logout(token: string | undefined) {
    if (!token) return;
    const session = await repo.findSessionByHash(sha256(token));
    if (session) await repo.revokeIfActive(session.id);
  },
};
