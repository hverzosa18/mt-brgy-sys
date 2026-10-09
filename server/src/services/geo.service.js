import { prisma } from '../db/prisma.js';
import { conflict, forbidden, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';

const contains = (value) => ({ contains: value, mode: 'insensitive' });

// ─── Provinces ──────────────────────────────────────────────────────────

export async function listProvinces(q) {
  const where = {
    ...(q.region && { region: q.region }),
    ...(q.search && { OR: [{ name: contains(q.search) }, { code: { startsWith: q.search } }] }),
  };
  const [data, total] = await prisma.$transaction([
    prisma.province.findMany({
      where,
      orderBy: { name: 'asc' },
      ...toSkipTake(q),
      include: { _count: { select: { cities: true } } },
    }),
    prisma.province.count({ where }),
  ]);
  return paginated(data, total, q);
}

export async function listRegions() {
  const rows = await prisma.province.findMany({ distinct: ['region'], select: { region: true }, orderBy: { region: 'asc' } });
  return rows.map((r) => r.region);
}

export async function getProvince(id) {
  const row = await prisma.province.findUnique({ where: { id }, include: { _count: { select: { cities: true } } } });
  if (!row) throw notFound('Province not found');
  return row;
}

export const createProvince = (data) => prisma.province.create({ data });

export async function updateProvince(id, data) {
  await getProvince(id);
  return prisma.province.update({ where: { id }, data });
}

export async function deleteProvince(id) {
  const row = await getProvince(id);
  if (row._count.cities > 0) throw conflict('Remove or move this province’s cities first');
  await prisma.province.delete({ where: { id } });
}

// ─── Cities / Municipalities ────────────────────────────────────────────

export async function listCities(q) {
  const where = {
    ...(q.provinceId && { provinceId: q.provinceId }),
    ...(q.type && { type: q.type }),
    ...(q.search && { OR: [{ name: contains(q.search) }, { code: { startsWith: q.search } }] }),
  };
  const [data, total] = await prisma.$transaction([
    prisma.city.findMany({
      where,
      orderBy: { name: 'asc' },
      ...toSkipTake(q),
      include: { province: { select: { id: true, name: true } }, _count: { select: { barangays: true } } },
    }),
    prisma.city.count({ where }),
  ]);
  return paginated(data, total, q);
}

export async function getCity(id) {
  const row = await prisma.city.findUnique({
    where: { id },
    include: { province: { select: { id: true, name: true } }, _count: { select: { barangays: true } } },
  });
  if (!row) throw notFound('City / municipality not found');
  return row;
}

export async function createCity(data) {
  await getProvince(data.provinceId);
  return prisma.city.create({ data });
}

export async function updateCity(id, data) {
  await getCity(id);
  if (data.provinceId) await getProvince(data.provinceId);
  return prisma.city.update({ where: { id }, data });
}

export async function deleteCity(id) {
  const row = await getCity(id);
  if (row._count.barangays > 0) throw conflict('Remove or move this city’s barangays first');
  await prisma.city.delete({ where: { id } });
}

// ─── Barangays (tenant-scoped) ──────────────────────────────────────────

const barangayInclude = {
  city: { select: { id: true, name: true, type: true, province: { select: { id: true, name: true, region: true } } } },
  _count: { select: { users: { where: { deletedAt: null } } } },
};

export async function listBarangays(q, tenant) {
  const filters = {
    ...(q.cityId && { cityId: q.cityId }),
    ...(q.provinceId && { city: { provinceId: q.provinceId } }),
    ...(q.status && { status: q.status }),
    ...(q.hasUsers === 'true' && { users: { some: { deletedAt: null } } }),
    ...(q.hasUsers === 'false' && { users: { none: { deletedAt: null } } }),
    ...(q.search && { OR: [{ name: contains(q.search) }, { code: { startsWith: q.search } }] }),
  };
  const where = { AND: [tenant.where('id'), filters] };
  const [data, total] = await prisma.$transaction([
    prisma.barangay.findMany({ where, orderBy: [{ name: 'asc' }, { code: 'asc' }], ...toSkipTake(q), include: barangayInclude }),
    prisma.barangay.count({ where }),
  ]);
  return paginated(data, total, q);
}

export async function getBarangay(id, tenant) {
  // AND (not object spread) so the tenant filter can never overwrite the requested id.
  const row = await prisma.barangay.findFirst({ where: { AND: [{ id }, tenant.where('id')] }, include: barangayInclude });
  if (!row) throw notFound('Barangay not found');
  return row;
}

export async function createBarangay(data) {
  await getCity(data.cityId);
  return prisma.barangay.create({ data, include: barangayInclude });
}

/** Barangay admins may only edit their own barangay's contact details. */
const BRGY_ADMIN_EDITABLE = ['address', 'contact', 'punongBarangay', 'secretary'];

export async function updateBarangay(id, data, tenant) {
  await getBarangay(id, tenant);
  let patch = data;
  if (!tenant.isSuperAdmin) {
    const blocked = Object.keys(data).filter((k) => !BRGY_ADMIN_EDITABLE.includes(k));
    if (blocked.length) throw forbidden(`Only a super admin can change: ${blocked.join(', ')}`);
    patch = Object.fromEntries(Object.entries(data).filter(([k]) => BRGY_ADMIN_EDITABLE.includes(k)));
  }
  if (patch.cityId) await getCity(patch.cityId);
  return prisma.barangay.update({ where: { id }, data: patch, include: barangayInclude });
}

export async function deleteBarangay(id, tenant) {
  const row = await getBarangay(id, tenant);
  const anyUsers = await prisma.user.count({ where: { barangayId: id } });
  if (anyUsers > 0 || row._count.users > 0) {
    throw conflict('This barangay has user accounts. Set it to inactive instead of deleting it.');
  }
  await prisma.barangay.delete({ where: { id } });
}
