import { Router } from 'express';
import { requireXhrHeader } from '../../middleware/authenticate.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { validateBody } from '../../middleware/validate.js';
import { authController as c } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schemas.js';

export const authRouter = Router();
authRouter.post('/register', authLimiter, validateBody(registerSchema), c.register);
authRouter.post('/login', authLimiter, validateBody(loginSchema), c.login);
authRouter.post('/refresh', requireXhrHeader, c.refresh);
authRouter.post('/logout', requireXhrHeader, c.logout);
