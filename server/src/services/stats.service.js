import { prisma } from '../db/prisma.js';

/** Super-admin dashboard: platform totals and per-barangay account counts. */
export async function adminSummary() {
  const [provinces, cities, barangays, activeBarangays, usersByRole, onboarded] = await Promise.all([
    prisma.province.count(),
    prisma.city.count(),
    prisma.barangay.count(),
    prisma.barangay.count({ where: { status: 'active', users: { some: { deletedAt: null } } } }),
    prisma.user.groupBy({ by: ['role'], where: { deletedAt: null }, _count: { _all: true } }),
    prisma.barangay.findMany({
      where: { users: { some: { deletedAt: null } } },
      take: 10,
      orderBy: { users: { _count: 'desc' } },
      select: {
        id: true,
        name: true,
        status: true,
        city: { select: { name: true, province: { select: { name: true } } } },
        _count: { select: { users: { where: { deletedAt: null } } } },
      },
    }),
  ]);

  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    provinces,
    cities,
    barangays,
    onboardedBarangays: activeBarangays,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    // Residents/households counts arrive with Phases 3–4.
    topBarangays: onboarded.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      city: b.city.name,
      province: b.city.province.name,
      users: b._count.users,
    })),
  };
}

/** Barangay dashboard: scoped to the caller's barangay. */
export async function barangaySummary(barangayId) {
  const [barangay, usersByRole] = await Promise.all([
    prisma.barangay.findUnique({
      where: { id: barangayId },
      select: {
        id: true,
        name: true,
        code: true,
        address: true,
        contact: true,
        status: true,
        city: { select: { name: true, type: true, province: { select: { name: true, region: true } } } },
      },
    }),
    prisma.user.groupBy({ by: ['role'], where: { barangayId, deletedAt: null }, _count: { _all: true } }),
  ]);
  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    barangay,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    residents: null,
    households: null,
    sectors: null,
  };
}
