import { z } from 'zod';

// PRODUCT_SPEC §A, DATABASE_SCHEMA §Trip/TripMember/TripInvitation
export const MAX_TRIP_DAYS = 90; // [ASSUMPTION] OPEN Q9
export const MAX_GROUP_SIZE = 25; // [ASSUMPTION] OPEN Q9

export const tripStatus = z.enum(['planning', 'confirmed', 'archived']);
export const itineraryEditPolicy = z.enum(['members', 'admins']);
export const memberRole = z.enum(['owner', 'admin', 'member']);
export const memberStatus = z.enum(['active', 'left', 'removed']);
export const inviteRole = z.enum(['admin', 'member']);
export const invitationStatus = z.enum(['pending', 'accepted', 'revoked', 'expired']);
export type MemberRole = z.infer<typeof memberRole>;

const currencies = new Set(Intl.supportedValuesOf('currency'));
export const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .refine((c) => currencies.has(c), 'Unknown ISO 4217 currency');

const isoDate = z.iso.date();
const dayDiff = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

function checkRange(v: { startDate?: string; endDate?: string }, ctx: z.RefinementCtx) {
  if (!v.startDate || !v.endDate) return;
  const d = dayDiff(v.startDate, v.endDate);
  // D-027: at least one night (end strictly after start). Past/horizon rules need a clock: see rules.ts.
  if (d < 1)
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'End date must be after the start date',
    });
  else if (d > MAX_TRIP_DAYS)
    ctx.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: `Trips can be at most ${MAX_TRIP_DAYS} days long`,
    });
}

const tripFields = {
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).optional(),
  startDate: isoDate,
  endDate: isoDate,
  currency: currencySchema,
};

export const createTripSchema = z.strictObject(tripFields).superRefine(checkRange);
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const updateTripSchema = z
  .strictObject({
    name: tripFields.name.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    currency: currencySchema.optional(),
    // archived only via POST /archive
    status: z.enum(['planning', 'confirmed']).optional(),
    itineraryEditPolicy: itineraryEditPolicy.optional(),
  })
  .superRefine(checkRange);
export type UpdateTripInput = z.infer<typeof updateTripSchema>;

export const listTripsQuerySchema = z.strictObject({ status: tripStatus.optional() });

export const updateMemberSchema = z.strictObject({ role: inviteRole });
export const transferOwnershipSchema = z.strictObject({ memberId: z.uuid() });

export const createInvitationSchema = z.strictObject({
  expiresInDays: z.int().min(1).max(30).default(7), // max 30 [ASSUMPTION]
  maxUses: z.int().min(1).max(MAX_GROUP_SIZE).optional(),
  roleOnJoin: inviteRole.default('member'),
  email: z.email().max(254).optional(), // stored only; email delivery is Phase 7
});
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

// Response DTOs
export interface Trip {
  id: string;
  name: string;
  description: string | null;
  startDate: string;
  endDate: string;
  currency: string;
  status: z.infer<typeof tripStatus>;
  itineraryEditPolicy: z.infer<typeof itineraryEditPolicy>;
  archivedAt: string | null;
  createdAt: string;
}

export interface Membership {
  id: string;
  userId: string;
  role: MemberRole;
  status: z.infer<typeof memberStatus>;
  joinedAt: string;
  leftAt: string | null;
}

export interface Member extends Membership {
  displayName: string;
  avatarUrl: string | null;
}

export interface TripWithMembership {
  trip: Trip;
  membership: Membership;
  counts: { members: number };
}

export interface Invitation {
  id: string;
  roleOnJoin: z.infer<typeof inviteRole>;
  email: string | null;
  expiresAt: string;
  maxUses: number | null;
  useCount: number;
  status: z.infer<typeof invitationStatus>;
  createdAt: string;
}

export interface InvitationPreview {
  tripName: string;
  organiserName: string;
  status: 'pending';
}
