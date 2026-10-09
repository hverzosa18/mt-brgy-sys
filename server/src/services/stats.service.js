import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';

const LIVING = { deletedAt: null, status: 'active' };

/** Active residents per sector, in one query using the GIN-indexed `sectors` array. */
async function sectorCounts(barangayId) {
  const rows = await prisma.$queryRaw`
    SELECT s.sector::text AS sector, COUNT(*)::int AS n
      FROM residents r, unnest(r.sectors) AS s(sector)
     WHERE r.deleted_at IS NULL AND r.status = 'active'
       ${barangayId ? Prisma.sql`AND r.barangay_id = ${barangayId}::uuid` : Prisma.empty}
     GROUP BY s.sector`;
  return Object.fromEntries(rows.map((r) => [r.sector, r.n]));
}

/** Super-admin dashboard: platform totals and per-barangay account counts. */
export async function adminSummary() {
  const [provinces, cities, barangays, activeBarangays, usersByRole, onboarded, residents, sectors] = await Promise.all([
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
        _count: { select: { users: { where: { deletedAt: null } }, residents: { where: LIVING } } },
      },
    }),
    prisma.resident.count({ where: LIVING }),
    sectorCounts(null),
  ]);

  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    provinces,
    cities,
    barangays,
    onboardedBarangays: activeBarangays,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    residents,
    sectors,
    // Household counts arrive with Phase 4.
    topBarangays: onboarded.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      city: b.city.name,
      province: b.city.province.name,
      users: b._count.users,
      residents: b._count.residents,
    })),
  };
}

/** Barangay dashboard: scoped to the caller's barangay. */
export async function barangaySummary(barangayId) {
  const [barangay, usersByRole, residents, sectors, byStatus] = await Promise.all([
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
    prisma.resident.count({ where: { barangayId, ...LIVING } }),
    sectorCounts(barangayId),
    prisma.resident.groupBy({ by: ['status'], where: { barangayId, deletedAt: null }, _count: { _all: true } }),
  ]);
  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    barangay,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    residents,
    residentsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
    households: null, // Phase 4
    sectors,
  };
}
