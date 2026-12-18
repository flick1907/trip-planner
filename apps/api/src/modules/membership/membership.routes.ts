import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { invitationLimiter } from '../../middleware/rateLimit.js';
import { uuidParam, validateBody } from '../../middleware/validate.js';
import { membershipController as c } from './membership.controller.js';
import {
  createInvitationSchema,
  transferOwnershipSchema,
  updateMemberSchema,
} from './membership.schemas.js';

/** Mounted under /trips/:tripId after authenticate + tripContext. */
export const tripMembershipRouter = Router({ mergeParams: true });
tripMembershipRouter.param('memberId', uuidParam);
tripMembershipRouter.param('id', uuidParam);
tripMembershipRouter.get('/members', c.list);
tripMembershipRouter.patch('/members/:memberId', validateBody(updateMemberSchema), c.changeRole);
tripMembershipRouter.delete('/members/:memberId', c.remove);
tripMembershipRouter.post(
  '/transfer-ownership',
  validateBody(transferOwnershipSchema),
  c.transferOwnership,
);
tripMembershipRouter.get('/invitations', c.listInvitations);
tripMembershipRouter.post('/invitations', validateBody(createInvitationSchema), c.createInvitation);
tripMembershipRouter.delete('/invitations/:id', c.revokeInvitation);

/** Public preview + authenticated accept, under /invitations. */
export const invitationsRouter = Router();
invitationsRouter.get('/:token', invitationLimiter, c.preview);
invitationsRouter.post('/:token/accept', invitationLimiter, authenticate, c.accept);
