import { prisma } from '../db/prisma.js';
import { verifyAccessToken } from '../services/token.service.js';
import { forbidden, unauthorized } from '../utils/httpError.js';

/**
 * Verifies the JWT access token (Authorization: Bearer <token>) and attaches the
 * current user to req.user. The user row is re-read so that deactivated or deleted
 * accounts lose access immediately rather than when their token expires.
 */
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('Missing access token');

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw unauthorized('Invalid or expired access token');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, name: true, email: true, role: true, barangayId: true, status: true, deletedAt: true },
  });
  if (!user || user.deletedAt || user.status !== 'active') throw unauthorized('Account is not active');

  req.user = { id: user.id, name: user.name, email: user.email, role: user.role, barangayId: user.barangayId };
  next();
}

/** Role guard: authorize('super_admin', 'brgy_admin') */
export const authorize =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden('You do not have permission to perform this action');
    next();
  };
