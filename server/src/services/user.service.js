import bcrypt from 'bcryptjs';
import { BARANGAY_ROLES, ROLES } from '../config/constants.js';
import { prisma } from '../db/prisma.js';
import { badRequest, forbidden, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';
import { publicUserSelect } from './auth.service.js';
import { revokeAllForUser } from './token.service.js';

const BCRYPT_ROUNDS = 12;
const contains = (value) => ({ contains: value, mode: 'insensitive' });

/** Every query is pinned to the caller's barangay unless they are a super admin. */
const scoped = (tenant, extra = {}) => ({ AND: [{ deletedAt: null }, tenant.where('barangayId'), extra] });

export async function listUsers(q, tenant) {
  const where = scoped(tenant, {
    ...(q.role && { role: q.role }),
    ...(q.status && { status: q.status }),
    ...(tenant.isSuperAdmin && q.barangayId && { barangayId: q.barangayId }),
    ...(q.search && { OR: [{ name: contains(q.search) }, { email: contains(q.search) }] }),
  });
  const [data, total] = await prisma.$transaction([
    prisma.user.findMany({ where, orderBy: [{ createdAt: 'desc' }], ...toSkipTake(q), select: publicUserSelect }),
    prisma.user.count({ where }),
  ]);
  return paginated(data, total, q);
}

export async function getUser(id, tenant) {
  const user = await prisma.user.findFirst({ where: scoped(tenant, { id }), select: publicUserSelect });
  if (!user) throw notFound('User not found');
  return user;
}

function assertRoleAllowed(role, tenant) {
  if (!tenant.isSuperAdmin && !BARANGAY_ROLES.includes(role)) {
    throw forbidden('Barangay admins can only assign barangay roles');
  }
}

async function assertBarangayExists(barangayId) {
  if (!barangayId) return;
  const exists = await prisma.barangay.count({ where: { id: barangayId } });
  if (!exists) throw badRequest('Selected barangay does not exist');
}

export async function createUser(input, tenant) {
  assertRoleAllowed(input.role, tenant);
  const barangayId = input.role === ROLES.SUPER_ADMIN ? null : input.barangayId;
  await assertBarangayExists(barangayId);

  return prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      status: input.status,
      barangayId,
      password: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    },
    select: publicUserSelect,
  });
}

export async function updateUser(id, input, tenant, actor) {
  const existing = await getUser(id, tenant);
  const isSelf = existing.id === actor.id;

  if (isSelf && input.role && input.role !== existing.role) throw forbidden('You cannot change your own role');
  if (isSelf && input.status === 'inactive') throw forbidden('You cannot deactivate your own account');
  if (input.role) assertRoleAllowed(input.role, tenant);
  if (!tenant.isSuperAdmin && input.barangayId && input.barangayId !== tenant.barangayId) {
    throw forbidden('You cannot move users to another barangay');
  }

  // Resolve the final role/barangay pair and enforce "super_admin ⇔ no barangay".
  const role = input.role ?? existing.role;
  let barangayId = input.barangayId !== undefined ? input.barangayId : existing.barangayId;
  if (role === ROLES.SUPER_ADMIN) barangayId = null;
  else if (!barangayId) throw badRequest('Barangay is required for this role');
  await assertBarangayExists(barangayId);

  const data = {
    ...(input.name !== undefined && { name: input.name }),
    ...(input.email !== undefined && { email: input.email }),
    ...(input.status !== undefined && { status: input.status }),
    role,
    barangayId,
    ...(input.password && { password: await bcrypt.hash(input.password, BCRYPT_ROUNDS), failedLoginAttempts: 0, lockedUntil: null }),
  };

  const updated = await prisma.user.update({ where: { id }, data, select: publicUserSelect });

  // Force re-login when access-relevant fields change.
  const accessChanged =
    input.password || (input.status && input.status !== existing.status) || role !== existing.role || barangayId !== existing.barangayId;
  if (accessChanged && !isSelf) await revokeAllForUser(id);

  return updated;
}

/** Soft delete (spec §12.2). The email is freed so it can be reused by a new account. */
export async function deleteUser(id, tenant, actor) {
  const existing = await getUser(id, tenant);
  if (existing.id === actor.id) throw forbidden('You cannot delete your own account');
  await prisma.user.update({
    where: { id },
    data: { deletedAt: new Date(), status: 'inactive', email: `${existing.email}.deleted.${Date.now()}` },
  });
  await revokeAllForUser(id);
}

export async function unlockUser(id, tenant) {
  await getUser(id, tenant);
  return prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null }, select: publicUserSelect });
}
