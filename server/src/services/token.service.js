import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function signAccessToken(user) {
  return jwt.sign({ role: user.role, barangayId: user.barangayId }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

const hashToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

/**
 * Refresh tokens are opaque random strings signed into a JWT (so tampering is
 * detectable) and also stored hashed in the DB so they can be rotated and revoked.
 */
export async function issueRefreshToken(userId, meta = {}) {
  const jti = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS);
  const token = jwt.sign({ jti }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d`,
  });
  await prisma.refreshToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, ipAddress: meta.ipAddress, userAgent: meta.userAgent },
  });
  return { token, expiresAt };
}

/** Returns the stored token row if the token is valid, unrevoked, and unexpired. */
export async function findValidRefreshToken(token) {
  try {
    jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    return null;
  }
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.revokedAt || row.expiresAt < new Date()) return null;
  return row;
}

export async function revokeRefreshToken(token) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllForUser(userId) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
