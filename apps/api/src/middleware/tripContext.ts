import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import { membershipService } from '../modules/membership/membership.service.js';

const uuid = z.uuid();
const notFound = () => new AppError('NOT_FOUND', 'Trip not found');

/** AUTH_AND_PERMISSIONS §Trip authorisation: non-members get 404 (no existence leak). */
export const tripContext: RequestHandler = async (req, _res, next) => {
  const tripId = String(req.params.tripId);
  if (!uuid.safeParse(tripId).success) throw notFound();
  const member = await membershipService.findActiveMember(tripId, req.actor!.userId);
  if (!member) throw notFound();
  req.member = member;
  next();
};

export const tripActor = (req: Parameters<RequestHandler>[0]) => ({
  ...req.actor!,
  member: req.member!,
});
