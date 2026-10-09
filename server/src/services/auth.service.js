import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { forbidden, unauthorized } from '../utils/httpError.js';
import { writeAuditLog, writeLoginLog } from './audit.service.js';
import {
  findValidRefreshToken,
  issueRefreshToken,
  revokeRefreshToken,
  signAccessToken,
} from './token.service.js';

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  barangayId: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  barangay: {
    select: {
      id: true,
      name: true,
      code: true,
      status: true,
      city: { select: { id: true, name: true, province: { select: { id: true, name: true } } } },
    },
  },
};

// A constant hash so unknown emails take as long as wrong passwords (no user enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function assertCanSignIn(user) {
  if (user.status !== 'active') throw forbidden('This account is inactive. Contact your administrator.');
  if (user.role !== 'super_admin') {
    if (!user.barangay) throw forbidden('No barangay assigned to this account');
    if (user.barangay.status !== 'active') throw forbidden('This barangay is currently inactive');
  }
}

/**
 * Validates credentials and applies account lockout (spec §12.7).
 * Every attempt — success or failure, with the reason — is written to login_logs (spec §6.4).
 */
export async function login({ email, password }, meta) {
  const user = await prisma.user.findFirst({
    where: { email, deletedAt: null },
    select: { ...publicUserSelect, password: true, failedLoginAttempts: true, lockedUntil: true },
  });

  const fail = async (reason, error) => {
    await writeLoginLog({ email, userId: user?.id, barangayId: user?.barangayId, status: 'failed', reason, ...meta });
    throw error;
  };

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    return fail('unknown_email', unauthorized('Invalid email or password'));
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    return fail('account_locked', forbidden(`Account locked due to repeated failed logins. Try again in ${mins} minute(s).`));
  }

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) {
    const attempts = user.failedLoginAttempts + 1;
    const lock = attempts >= env.LOGIN_MAX_ATTEMPTS;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60000) : null,
      },
    });
    return fail(
      lock ? 'wrong_password_locked' : 'wrong_password',
      unauthorized(
        lock ? `Too many failed attempts. Account locked for ${env.LOGIN_LOCK_MINUTES} minutes.` : 'Invalid email or password'
      )
    );
  }

  try {
    assertCanSignIn(user);
  } catch (err) {
    return fail(signInBlockReason(user), err);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    select: publicUserSelect,
  });

  const accessToken = signAccessToken(updated);
  const refresh = await issueRefreshToken(updated.id, meta);
  await writeLoginLog({ email, userId: updated.id, barangayId: updated.barangayId, status: 'success', ...meta });
  return { user: updated, accessToken, refresh };
}

function signInBlockReason(user) {
  if (user.status !== 'active') return 'account_inactive';
  if (!user.barangay) return 'no_barangay';
  return 'barangay_inactive';
}

/** Rotates the refresh token: the old one is revoked and a new pair is issued. */
export async function refresh(rawToken, meta) {
  if (!rawToken) throw unauthorized('No refresh token');
  const row = await findValidRefreshToken(rawToken);
  if (!row) throw unauthorized('Session expired. Please sign in again.');

  const user = await prisma.user.findFirst({ where: { id: row.userId, deletedAt: null }, select: publicUserSelect });
  if (!user) throw unauthorized('Account no longer exists');
  assertCanSignIn(user);

  await revokeRefreshToken(rawToken);
  const accessToken = signAccessToken(user);
  const next = await issueRefreshToken(user.id, meta);
  return { user, accessToken, refresh: next };
}

/** Revokes the refresh token and records a logout audit entry. */
export async function logout(rawToken, meta) {
  if (!rawToken) return;
  const row = await findValidRefreshToken(rawToken);
  await revokeRefreshToken(rawToken);
  if (row) {
    const user = await prisma.user.findUnique({ where: { id: row.userId }, select: { id: true, barangayId: true } });
    await writeAuditLog({ module: 'auth', action: 'logout', userId: user?.id, barangayId: user?.barangayId, recordId: user?.id, ...meta });
  }
}

export async function me(userId) {
  return prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
}
