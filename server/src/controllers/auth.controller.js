import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from '../config/constants.js';
import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import { clientMeta } from '../utils/request.js';

const cookieOptions = (expires) => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  path: REFRESH_COOKIE_PATH,
  ...(expires && { expires }),
});

const sendSession = (res, { user, accessToken, refresh }) => {
  res.cookie(REFRESH_COOKIE, refresh.token, cookieOptions(refresh.expiresAt));
  res.json({ user, accessToken });
};

export async function login(req, res) {
  const session = await authService.login(req.valid.body, clientMeta(req));
  sendSession(res, session);
}

export async function refresh(req, res) {
  try {
    const session = await authService.refresh(req.cookies?.[REFRESH_COOKIE], clientMeta(req));
    sendSession(res, session);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
    throw err;
  }
}

export async function logout(req, res) {
  await authService.logout(req.cookies?.[REFRESH_COOKIE], clientMeta(req));
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
  res.status(204).end();
}

export async function me(req, res) {
  res.json({ user: await authService.me(req.user.id) });
}
