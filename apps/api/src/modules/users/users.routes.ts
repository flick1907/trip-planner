import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { validateBody } from '../../middleware/validate.js';
import { usersController as c } from './users.controller.js';
import { changePasswordSchema, updateMeSchema } from './users.schemas.js';

export const usersRouter = Router();
usersRouter.use('/me', authenticate);
usersRouter.get('/me', c.getMe);
usersRouter.patch('/me', validateBody(updateMeSchema), c.updateMe);
usersRouter.post('/me/password', authLimiter, validateBody(changePasswordSchema), c.changePassword);
