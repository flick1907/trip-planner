import type { Prisma } from '../../generated/prisma/client.js';
import { db, type Tx } from '../../lib/db.js';

// Every trip-scoped lookup filters on tripId (SECURITY.md §IDOR).
export const membershipRepository = {
  findActive: (tripId: string, userId: string) =>
    db.tripMember.findFirst({
      where: { tripId, userId, status: 'active' },
      include: { trip: true },
    }),
  findInTrip: (tripId: string, memberId: string, tx: Tx = db) =>
    tx.tripMember.findFirst({ where: { id: memberId, tripId } }),
  findByUser: (tripId: string, userId: string, tx: Tx = db) =>
    tx.tripMember.findUnique({ where: { tripId_userId: { tripId, userId } } }),
  listWithUsers: (tripId: string) =>
    db.tripMember.findMany({
      where: { tripId },
      include: { user: { select: { displayName: true, avatarUrl: true, deletedAt: true } } },
      orderBy: { joinedAt: 'asc' },
    }),
  countActive: (tripId: string, tx: Tx = db) =>
    tx.tripMember.count({ where: { tripId, status: 'active' } }),
  findOwnerName: (tripId: string) =>
    db.tripMember.findFirst({
      where: { tripId, role: 'owner', status: 'active' },
      select: { user: { select: { displayName: true, deletedAt: true } } },
    }),
  create: (data: Prisma.TripMemberUncheckedCreateInput, tx: Tx = db) =>
    tx.tripMember.create({ data }),
  update: (tripId: string, id: string, data: Prisma.TripMemberUpdateInput, tx: Tx = db) =>
    tx.tripMember.update({ where: { id, tripId }, data }),

  // Invitations
  listInvitations: (tripId: string) =>
    db.tripInvitation.findMany({ where: { tripId }, orderBy: { createdAt: 'desc' } }),
  findInvitationInTrip: (tripId: string, id: string) =>
    db.tripInvitation.findFirst({ where: { id, tripId } }),
  findInvitationByHash: (tokenHash: string) =>
    db.tripInvitation.findUnique({ where: { tokenHash }, include: { trip: true } }),
  /** Row lock for accept (SYSTEM_ARCHITECTURE §Transaction boundaries). */
  lockInvitationByHash: async (tx: Tx, tokenHash: string) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM trip_invitations WHERE token_hash = ${tokenHash} FOR UPDATE`;
    return rows[0]
      ? tx.tripInvitation.findUnique({ where: { id: rows[0].id }, include: { trip: true } })
      : null;
  },
  createInvitation: (data: Prisma.TripInvitationUncheckedCreateInput) =>
    db.tripInvitation.create({ data }),
  updateInvitation: (id: string, data: Prisma.TripInvitationUpdateInput, tx: Tx = db) =>
    tx.tripInvitation.update({ where: { id }, data }),
};
