import type { ChangePasswordInput, UpdateMeInput, User } from '@rendezvous/shared';
import { AppError, unauthenticated } from '../../lib/errors.js';
import { uuidv7 } from '../../lib/id.js';
import { assertNotCommon, hashPassword, verifyPassword } from '../../lib/password.js';
import type { Tx } from '../../lib/db.js';
import type { Actor } from '../../lib/actor.js';
import { usersRepository as repo } from './users.repository.js';

type UserRow = NonNullable<Awaited<ReturnType<typeof repo.findActiveById>>>;

export const toUserDto = (u: UserRow): User => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl,
  locale: u.locale,
  createdAt: u.createdAt.toISOString(),
});

async function requireUser(id: string) {
  const u = await repo.findActiveById(id);
  if (!u) throw unauthenticated(); // deleted/anonymised account
  return u;
}

export const usersService = {
  /** For auth module: includes password hash — never return to clients. */
  findForLogin: (email: string) => repo.findActiveByEmail(email),
  requireUser,
  create: (input: { email: string; passwordHash: string; displayName: string }, tx?: Tx) =>
    repo.create({ id: uuidv7(), ...input }, tx),

  getMe: async (actor: Actor) => toUserDto(await requireUser(actor.userId)),

  updateMe: async (actor: Actor, input: UpdateMeInput) => {
    await requireUser(actor.userId);
    return toUserDto(await repo.update(actor.userId, input));
  },

  changePassword: async (actor: Actor, input: ChangePasswordInput) => {
    const u = await requireUser(actor.userId);
    if (!(await verifyPassword(u.passwordHash, input.currentPassword)))
      throw new AppError('VALIDATION_ERROR', 'Current password is incorrect', [
        { path: 'currentPassword', message: 'Incorrect password' },
      ]);
    assertNotCommon(input.newPassword);
    await repo.update(u.id, { passwordHash: await hashPassword(input.newPassword) });
  },
};
