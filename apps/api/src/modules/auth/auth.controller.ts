import type { CookieOptions, Request, Response } from 'express';
import { isProd } from '../../lib/config.js';
import { REFRESH_TTL_MS } from '../../lib/tokens.js';
import { authService, type ClientMeta } from './auth.service.js';

export const REFRESH_COOKIE = 'rv_refresh';
const cookieOpts: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: 'lax',
  path: '/api/v1/auth',
};

const meta = (req: Request): ClientMeta => ({
  userAgent: req.get('user-agent')?.slice(0, 512) ?? null,
  ip: req.ip ?? null,
});
const readCookie = (req: Request): string | undefined => req.cookies?.[REFRESH_COOKIE];
const setCookie = (res: Response, token: string) =>
  res.cookie(REFRESH_COOKIE, token, { ...cookieOpts, maxAge: REFRESH_TTL_MS });

export const authController = {
  register: async (req: Request, res: Response) => {
    const { refreshToken, ...data } = await authService.register(req.body, meta(req));
    setCookie(res, refreshToken).status(201).json({ data });
  },
  login: async (req: Request, res: Response) => {
    const { refreshToken, ...data } = await authService.login(req.body, meta(req));
    setCookie(res, refreshToken).json({ data });
  },
  refresh: async (req: Request, res: Response) => {
    try {
      const { refreshToken, accessToken } = await authService.refresh(readCookie(req), meta(req));
      setCookie(res, refreshToken).json({ data: { accessToken } });
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, cookieOpts);
      throw err;
    }
  },
  logout: async (req: Request, res: Response) => {
    await authService.logout(readCookie(req));
    res.clearCookie(REFRESH_COOKIE, cookieOpts).status(204).end();
  },
};
