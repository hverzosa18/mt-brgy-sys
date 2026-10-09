import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { badRequest, conflict, forbidden, HttpError, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';
import { toResident } from './resident.service.js';

const LIVE = { deletedAt: null };
const scoped = (tenant, extra = {}) => ({ AND: [LIVE, tenant.where('barangayId'), extra] });
const contains = (v) => ({ contains: v, mode: 'insensitive' });

const personSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  sex: true,
  birthDate: true,
  status: true,
  sectors: true,
  relationshipToHead: true,
  photoUrl: true,
  validIdUrl: true,
  contact: true,
  householdId: true,
  updatedAt: true,
};

const memberCount = { _count: { select: { members: { where: LIVE } } } };

/** API shape: memberCount instead of _count, head with age/fullName. */
function toHousehold(row) {
  if (!row) return row;
  const { _count, head, members, ...rest } = row;
  return {
    ...rest,
    memberCount: _count?.members ?? members?.length ?? 0,
    head: head ? toResident(head) : null,
    ...(members && { members: sortMembers(members.map(toResident), rest.headId) }),
  };
}

const RELATION_ORDER = ['head', 'spouse', 'child', 'grandchild', 'parent', 'grandparent', 'sibling', 'in_law', 'relative', 'non_relative'];
function sortMembers(members, headId) {
  const rank = (m) => (m.id === headId ? -1 : RELATION_ORDER.indexOf(m.relationshipToHead ?? '') + 1 || 99);
  return members.sort((a, b) => rank(a) - rank(b) || (a.birthDate ?? '').localeCompare(b.birthDate ?? ''));
}

// ─── Queries ────────────────────────────────────────────────────────────

/** Each word must match the household no., purok, street, landmark, or the head's name. */
function searchWhere(search) {
  return search
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5)
    .map((w) => ({
      OR: [
        { householdNo: contains(w) },
        { purok: contains(w) },
        { street: contains(w) },
        { landmark: contains(w) },
        { head: { OR: [{ firstName: contains(w) }, { lastName: contains(w) }] } },
      ],
    }));
}

const ORDER = {
  number: [{ householdNo: 'asc' }],
  newest: [{ createdAt: 'desc' }],
  members: [{ members: { _count: 'desc' } }, { householdNo: 'asc' }],
};

/** Where-clause shared by the list and the CSV export. */
export function householdWhere(q, tenant) {
  return scoped(tenant, {
    AND: [
      q.purok ? { purok: { equals: q.purok, mode: 'insensitive' } } : {},
      q.hasHead === 'true' ? { headId: { not: null } } : q.hasHead === 'false' ? { headId: null } : {},
      ...(q.search ? searchWhere(q.search) : []),
    ],
  });
}

export async function listHouseholds(q, tenant) {
  const where = householdWhere(q, tenant);
  const [rows, total] = await prisma.$transaction([
    prisma.household.findMany({
      where,
      orderBy: ORDER[q.sort],
      ...toSkipTake(q),
      include: { head: { select: personSelect }, ...memberCount },
    }),
    prisma.household.count({ where }),
  ]);
  return paginated(rows.map(toHousehold), total, q);
}

async function findRow(id, tenant, db = prisma) {
  const row = await db.household.findFirst({
    where: scoped(tenant, { id }),
    include: {
      head: { select: personSelect },
      members: { where: LIVE, select: personSelect },
      ...memberCount,
    },
  });
  if (!row) throw notFound('Household not found');
  return row;
}

export const getHousehold = async (id, tenant) => toHousehold(await findRow(id, tenant));

export async function listPuroks(tenant) {
  const rows = await prisma.household.findMany({
    where: scoped(tenant, { purok: { not: null } }),
    distinct: ['purok'],
    select: { purok: true },
    orderBy: { purok: 'asc' },
  });
  return rows.map((r) => r.purok).filter(Boolean);
}

/** Suggests the next numeric household no. (e.g. "0042") for the caller's barangay. */
export async function nextHouseholdNo(tenant) {
  const [row] = await prisma.$queryRaw`
    SELECT COALESCE(MAX(CASE WHEN household_no ~ '^[0-9]{1,9}$' THEN household_no::int END), 0) + 1 AS next
      FROM households
     WHERE barangay_id = ${tenant.barangayId}::uuid`;
  return String(row?.next ?? 1).padStart(4, '0');
}

// ─── Member helpers ─────────────────────────────────────────────────────

async function loadResident(db, residentId, barangayId) {
  const r = await db.resident.findFirst({
    where: { id: residentId, barangayId, deletedAt: null },
    select: { ...personSelect, household: { select: { id: true, householdNo: true, deletedAt: true } }, headOf: { select: { id: true } } },
  });
  if (!r) throw badRequest('Resident not found in this barangay');
  return r;
}

/** Links a resident to a household. Moving out of another household requires `move`. */
async function attach(db, household, resident, { relationshipToHead, move }) {
  const current = resident.household && !resident.household.deletedAt ? resident.household : null;
  if (current && current.id !== household.id) {
    if (!move) {
      throw new HttpError(409, `This resident is already a member of household ${current.householdNo}.`, {
        code: 'in_other_household',
        householdId: current.id,
        householdNo: current.householdNo,
      });
    }
    // Leaving the old household: they can no longer head it.
    if (resident.headOf) await db.household.update({ where: { id: resident.headOf.id }, data: { headId: null } });
  }
  await db.resident.update({
    where: { id: resident.id },
    data: { householdId: household.id, ...(relationshipToHead !== undefined && { relationshipToHead }) },
  });
  return current;
}

// ─── Mutations ──────────────────────────────────────────────────────────

/** Turns the (barangay_id, household_no) unique violation into a readable 409. */
async function withNumberCheck(householdNo, fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw conflict(`Household no. ${householdNo} is already used in this barangay`);
    }
    throw err;
  }
}

export async function createHousehold(input, tenant) {
  if (!tenant.barangayId) throw forbidden('Households are registered by barangay accounts');
  const { headId, ...data } = input;
  const id = await withNumberCheck(data.householdNo, () => prisma.$transaction(async (tx) => {
    const household = await tx.household.create({ data: { ...data, barangayId: tenant.barangayId } });
    if (headId) {
      const head = await loadResident(tx, headId, tenant.barangayId);
      await attach(tx, household, head, { relationshipToHead: 'head', move: false });
      await tx.household.update({ where: { id: household.id }, data: { headId } });
    }
    return household.id;
  }));
  return getHousehold(id, tenant);
}

export async function updateHousehold(id, input, tenant) {
  await findRow(id, tenant);
  await withNumberCheck(input.householdNo, () => prisma.household.update({ where: { id }, data: input }));
  return getHousehold(id, tenant);
}

/**
 * Soft delete (spec §12.2). Members are unlinked so they can join another household;
 * the household number is freed for reuse.
 */
export async function deleteHousehold(id, tenant) {
  const row = await findRow(id, tenant);
  await prisma.$transaction([
    prisma.resident.updateMany({ where: { householdId: id }, data: { householdId: null, relationshipToHead: null } }),
    prisma.household.update({
      where: { id },
      data: { deletedAt: new Date(), headId: null, householdNo: `${row.householdNo}~deleted~${Date.now()}` },
    }),
  ]);
}

export async function addMember(id, input, tenant) {
  await prisma.$transaction(async (tx) => {
    const household = await findRow(id, tenant, tx);
    const resident = await loadResident(tx, input.residentId, household.barangayId);
    if (resident.householdId === id) throw conflict('This resident is already a member of this household');
    await attach(tx, household, resident, input);
  });
  return getHousehold(id, tenant);
}

export async function updateMember(id, residentId, input, tenant) {
  const household = await findRow(id, tenant);
  if (!household.members.some((m) => m.id === residentId)) throw notFound('Member not found in this household');
  if (household.headId === residentId && input.relationshipToHead && input.relationshipToHead !== 'head') {
    throw badRequest('Choose a new household head first');
  }
  await prisma.resident.update({ where: { id: residentId }, data: { relationshipToHead: input.relationshipToHead } });
  return getHousehold(id, tenant);
}

export async function removeMember(id, residentId, tenant) {
  const household = await findRow(id, tenant);
  if (!household.members.some((m) => m.id === residentId)) throw notFound('Member not found in this household');
  await prisma.$transaction([
    ...(household.headId === residentId ? [prisma.household.update({ where: { id }, data: { headId: null } })] : []),
    prisma.resident.update({ where: { id: residentId }, data: { householdId: null, relationshipToHead: null } }),
  ]);
  return getHousehold(id, tenant);
}

/** Makes a member the head. The previous head stays a member (relationship cleared for review). */
export async function setHead(id, residentId, tenant) {
  await prisma.$transaction(async (tx) => {
    const household = await findRow(id, tenant, tx);
    const resident = await loadResident(tx, residentId, household.barangayId);
    if (resident.householdId !== id) throw badRequest('Add this resident as a member before making them head');
    if (resident.headOf && resident.headOf.id !== id) throw conflict('This resident already heads another household');
    if (household.headId && household.headId !== residentId) {
      await tx.resident.update({ where: { id: household.headId }, data: { relationshipToHead: null } });
    }
    await tx.household.update({ where: { id }, data: { headId: residentId } });
    await tx.resident.update({ where: { id: residentId }, data: { relationshipToHead: 'head' } });
  });
  return getHousehold(id, tenant);
}

/** Tiny summary used by the resident profile ("Member of household 0042"). */
export function householdRef(h) {
  return h && !h.deletedAt ? { id: h.id, householdNo: h.householdNo } : null;
}
