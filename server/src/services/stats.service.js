import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { todayISO } from '../utils/dates.js';
import { eligibilitySummary, upcomingRenewals } from './eligibility.service.js';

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
  const [provinces, cities, barangays, activeBarangays, usersByRole, onboarded, residents, sectors, households] = await Promise.all([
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
        _count: {
          select: { users: { where: { deletedAt: null } }, residents: { where: LIVING }, households: { where: { deletedAt: null } } },
        },
      },
    }),
    prisma.resident.count({ where: LIVING }),
    sectorCounts(null),
    prisma.household.count({ where: { deletedAt: null } }),
  ]);

  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    provinces,
    cities,
    barangays,
    onboardedBarangays: activeBarangays,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    residents,
    households,
    sectors,
    topBarangays: onboarded.map((b) => ({
      id: b.id,
      name: b.name,
      status: b.status,
      city: b.city.name,
      province: b.city.province.name,
      users: b._count.users,
      residents: b._count.residents,
      households: b._count.households,
    })),
  };
}

/** Barangay dashboard: scoped to the caller's barangay. */
export async function barangaySummary(barangayId) {
  const [barangay, usersByRole, residents, sectors, byStatus, households, unassigned, renewals] = await Promise.all([
    prisma.barangay.findUnique({
      where: { id: barangayId },
      select: {
        id: true,
        name: true,
        code: true,
        address: true,
        contact: true,
        punongBarangay: true,
        secretary: true,
        status: true,
        city: { select: { name: true, type: true, province: { select: { name: true, region: true } } } },
      },
    }),
    prisma.user.groupBy({ by: ['role'], where: { barangayId, deletedAt: null }, _count: { _all: true } }),
    prisma.resident.count({ where: { barangayId, ...LIVING } }),
    sectorCounts(barangayId),
    prisma.resident.groupBy({ by: ['status'], where: { barangayId, deletedAt: null }, _count: { _all: true } }),
    prisma.household.count({ where: { barangayId, deletedAt: null } }),
    prisma.resident.count({ where: { barangayId, ...LIVING, householdId: null } }),
    upcomingRenewals(barangayId, 5),
  ]);
  const roles = Object.fromEntries(usersByRole.map((r) => [r.role, r._count._all]));
  return {
    barangay,
    users: { total: Object.values(roles).reduce((a, b) => a + b, 0), byRole: roles },
    residents,
    residentsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
    households,
    residentsWithoutHousehold: unassigned,
    sectors,
    upcomingRenewals: renewals,
  };
}

// ─── Charts (Phase 6) ───────────────────────────────────────────────────

const AGE_BUCKETS = Array.from({ length: 17 }, (_, i) => i * 5); // 0,5,…,80

/** Monthly new registrations for the last 12 months, in the barangays' timezone. */
async function monthlyRegistrations(barangayId, today, tz) {
  const scope = barangayId ? Prisma.sql`AND r.barangay_id = ${barangayId}::uuid` : Prisma.empty;
  const rows = await prisma.$queryRaw`
    SELECT to_char(m, 'YYYY-MM') AS month, COUNT(r.id)::int AS n
      FROM generate_series(date_trunc('month', ${today}::date) - interval '11 months', date_trunc('month', ${today}::date), interval '1 month') AS m
      LEFT JOIN residents r
             ON date_trunc('month', (r.created_at AT TIME ZONE 'UTC') AT TIME ZONE ${tz}) = m
            AND r.deleted_at IS NULL ${scope}
     GROUP BY m ORDER BY m`;
  return rows.map((r) => ({ month: r.month, residents: r.n }));
}

export async function chartData(tenant) {
  const today = todayISO();
  const tz = env.JOB_TIMEZONE;
  const barangayId = tenant.barangayId;
  const scope = barangayId ? Prisma.sql`AND barangay_id = ${barangayId}::uuid` : Prisma.empty;

  const [ageRows, registrations, sectorRows] = await Promise.all([
    prisma.$queryRaw`
      SELECT GREATEST(LEAST(floor(date_part('year', age(${today}::date, birth_date)) / 5) * 5, 80), 0)::int AS bucket,
             sex, COUNT(*)::int AS n
        FROM residents
       WHERE deleted_at IS NULL AND status = 'active' AND birth_date <= ${today}::date ${scope}
       GROUP BY 1, 2`,
    monthlyRegistrations(barangayId, today, tz),
    eligibilitySummary(tenant),
  ]);

  // Population pyramid: one row per 5-year band, male / female counts.
  const ageSex = AGE_BUCKETS.map((b) => ({
    band: b === 80 ? '80+' : `${b}–${b + 4}`,
    male: ageRows.find((r) => r.bucket === b && r.sex === 'male')?.n ?? 0,
    female: ageRows.find((r) => r.bucket === b && r.sex === 'female')?.n ?? 0,
  })).reverse(); // oldest on top

  const sectors = sectorRows.map((s) => ({ code: s.code, label: s.label, residents: s.total }));

  if (barangayId) {
    const purokRows = await prisma.$queryRaw`
      SELECT CASE WHEN h.id IS NULL THEN 'Not in a household'
                  WHEN h.purok IS NULL OR h.purok = '' THEN 'No purok'
                  ELSE h.purok END AS purok,
             COUNT(*)::int AS n
        FROM residents r
        LEFT JOIN households h ON h.id = r.household_id AND h.deleted_at IS NULL
       WHERE r.deleted_at IS NULL AND r.status = 'active' AND r.barangay_id = ${barangayId}::uuid
       GROUP BY 1 ORDER BY 2 DESC`;
    // Keep the chart readable: top 10 puroks, the rest folded into "Other".
    const top = purokRows.slice(0, 10).map((r) => ({ purok: r.purok, residents: r.n }));
    const rest = purokRows.slice(10).reduce((sum, r) => sum + r.n, 0);
    return { ageSex, registrations, sectors, puroks: rest ? [...top, { purok: 'Other puroks', residents: rest }] : top };
  }

  const topRows = await prisma.$queryRaw`
    SELECT b.id, b.name, c.name AS city, COUNT(r.id)::int AS n
      FROM residents r
      JOIN barangays b ON b.id = r.barangay_id
      JOIN cities c ON c.id = b.city_id
     WHERE r.deleted_at IS NULL AND r.status = 'active'
     GROUP BY b.id, b.name, c.name
     ORDER BY n DESC LIMIT 10`;
  return {
    ageSex,
    registrations,
    sectors,
    topBarangays: topRows.map((r) => ({ id: r.id, barangay: `${r.name}, ${r.city}`, residents: r.n })),
  };
}
