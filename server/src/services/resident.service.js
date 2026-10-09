import { ageFrom, PHOTO_MIME_TYPES, VALID_ID_MIME_TYPES } from '@brgy/shared';
import { prisma } from '../db/prisma.js';
import { HttpError, forbidden, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';
import { applyAutoRules } from './eligibility.service.js';
import { fileInfo, removeUpload, saveUpload } from './storage.service.js';

// ─── Helpers ────────────────────────────────────────────────────────────

const toDate = (iso) => new Date(`${iso}T00:00:00.000Z`); // @db.Date — store the calendar day as UTC midnight
const dateOnly = (d) => (d ? d.toISOString().slice(0, 10) : null);

/** API shape: adds age / fullName and exposes dates as YYYY-MM-DD. */
export function toResident(row) {
  if (!row) return row;
  const birthDate = dateOnly(row.birthDate);
  const { household, headOf, ...rest } = row;
  return {
    ...rest,
    ...(household !== undefined && { household: household && !household.deletedAt ? { id: household.id, householdNo: household.householdNo, purok: household.purok ?? null } : null }),
    ...(headOf !== undefined && { isHead: Boolean(headOf) }),
    birthDate,
    age: birthDate ? ageFrom(birthDate) : null,
    fullName: [row.firstName, row.middleName, row.lastName, row.suffix].filter(Boolean).join(' '),
    hasPhoto: Boolean(row.photoUrl),
    hasValidId: Boolean(row.validIdUrl),
  };
}

const scoped = (tenant, extra = {}) => ({ AND: [{ deletedAt: null }, tenant.where('barangayId'), extra] });

const contains = (v) => ({ contains: v, mode: 'insensitive' });

/** Every word must match some part of the name: "juan cruz" finds "Juan Dela Cruz". */
function nameSearch(search) {
  const words = search.split(/\s+/).filter(Boolean).slice(0, 5);
  return words.map((w) => ({
    OR: [{ firstName: contains(w) }, { middleName: contains(w) }, { lastName: contains(w) }, { suffix: contains(w) }],
  }));
}

/** Birth-date bounds for an age range, relative to today. */
function ageRange(ageMin, ageMax) {
  const today = new Date();
  const shift = (years) => {
    const d = new Date(Date.UTC(today.getFullYear() - years, today.getMonth(), today.getDate()));
    return d;
  };
  const birthDate = {};
  if (ageMin !== undefined) birthDate.lte = shift(ageMin); // born on/before today − min years
  if (ageMax !== undefined) birthDate.gt = shift(ageMax + 1); // born after today − (max+1) years
  return Object.keys(birthDate).length ? { birthDate } : {};
}

// ─── Queries ────────────────────────────────────────────────────────────

const listSelect = {
  id: true,
  barangayId: true,
  householdId: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  sex: true,
  birthDate: true,
  civilStatus: true,
  contact: true,
  address: true,
  photoUrl: true,
  validIdUrl: true,
  status: true,
  sectors: true,
  relationshipToHead: true,
  createdAt: true,
  updatedAt: true,
  household: { select: { id: true, householdNo: true, deletedAt: true } },
};

const ORDER = {
  name: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  age: [{ birthDate: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
};

/** Where-clause shared by the list and the CSV export. */
export function residentWhere(q, tenant) {
  const filters = [
    q.sector ? { sectors: { hasSome: q.sector } } : {},
    q.status && q.status !== 'all' ? { status: q.status } : {},
    q.sex ? { sex: q.sex } : {},
    q.householdId ? { householdId: q.householdId } : {},
    q.unassigned === 'true' ? { householdId: null } : {},
    tenant.isSuperAdmin && q.barangayId ? { barangayId: q.barangayId } : {},
    ageRange(q.ageMin, q.ageMax),
    ...(q.search ? nameSearch(q.search) : []),
  ];
  return scoped(tenant, { AND: filters });
}

export async function listResidents(q, tenant) {
  const where = residentWhere(q, tenant);
  const [rows, total] = await prisma.$transaction([
    prisma.resident.findMany({ where, select: listSelect, orderBy: ORDER[q.sort], ...toSkipTake(q) }),
    prisma.resident.count({ where }),
  ]);
  return paginated(rows.map(toResident), total, q);
}

async function findRow(id, tenant) {
  const row = await prisma.resident.findFirst({
    where: scoped(tenant, { id }),
    include: {
      barangay: { select: { id: true, name: true, city: { select: { name: true } } } },
      household: { select: { id: true, householdNo: true, purok: true, deletedAt: true } },
      headOf: { select: { id: true } },
    },
  });
  if (!row) throw notFound('Resident not found');
  return row;
}

export const getResident = async (id, tenant) => toResident(await findRow(id, tenant));

// ─── Mutations ──────────────────────────────────────────────────────────

async function assertNotDuplicate({ barangayId, firstName, lastName, birthDate }, excludeId) {
  const match = await prisma.resident.findFirst({
    where: {
      barangayId,
      deletedAt: null,
      firstName: { equals: firstName, mode: 'insensitive' },
      lastName: { equals: lastName, mode: 'insensitive' },
      birthDate: toDate(birthDate),
      ...(excludeId && { NOT: { id: excludeId } }),
    },
    select: { id: true },
  });
  if (match) {
    throw new HttpError(409, 'A resident with the same name and birth date is already registered in this barangay.', {
      code: 'possible_duplicate',
      residentId: match.id,
    });
  }
}

export async function createResident(input, tenant, { allowDuplicate = false } = {}) {
  if (!tenant.barangayId) throw forbidden('Residents are registered by barangay accounts');
  if (!allowDuplicate) await assertNotDuplicate({ ...input, barangayId: tenant.barangayId });

  // Sectors come from eligibility records; auto rules (e.g. Senior at 60) run on every save (spec §10.1).
  const id = await prisma.$transaction(async (tx) => {
    const row = await tx.resident.create({
      data: { ...input, barangayId: tenant.barangayId, birthDate: toDate(input.birthDate), profile: input.profile ?? {} },
    });
    await applyAutoRules(tx, row);
    return row.id;
  });
  return getResident(id, tenant);
}

export async function updateResident(id, input, tenant, { allowDuplicate = false } = {}) {
  const existing = await findRow(id, tenant);
  const birthDate = input.birthDate ?? dateOnly(existing.birthDate);

  const nameChanged = input.firstName || input.lastName || input.birthDate;
  if (nameChanged && !allowDuplicate) {
    await assertNotDuplicate(
      {
        barangayId: existing.barangayId,
        firstName: input.firstName ?? existing.firstName,
        lastName: input.lastName ?? existing.lastName,
        birthDate,
      },
      id
    );
  }

  await prisma.$transaction(async (tx) => {
    const row = await tx.resident.update({
      where: { id },
      data: {
        ...input,
        ...(input.birthDate && { birthDate: toDate(input.birthDate) }),
        // Profile is merged so a partial update doesn't wipe other socio-economic fields.
        ...(input.profile && { profile: { ...(existing.profile ?? {}), ...input.profile } }),
      },
    });
    await applyAutoRules(tx, row);
  });
  return getResident(id, tenant);
}

/** Soft delete (spec §12.2) — the row and its files stay so audit references remain valid. */
export async function deleteResident(id, tenant) {
  const row = await findRow(id, tenant);
  await prisma.$transaction([
    // A deleted resident can't stay household head.
    ...(row.headOf ? [prisma.household.update({ where: { id: row.headOf.id }, data: { headId: null } })] : []),
    prisma.resident.update({ where: { id }, data: { deletedAt: new Date() } }),
  ]);
}

// ─── Files: photo & valid ID ────────────────────────────────────────────

const FILE_KINDS = {
  photo: { column: 'photoUrl', allowed: PHOTO_MIME_TYPES, label: 'photo' },
  'valid-id': { column: 'validIdUrl', allowed: VALID_ID_MIME_TYPES, label: 'valid ID' },
};

export async function setResidentFile(id, kind, file, tenant) {
  const spec = FILE_KINDS[kind];
  const existing = await findRow(id, tenant);
  const key = await saveUpload(file, { folder: `residents/${existing.barangayId}/${kind}`, allowed: spec.allowed });
  try {
    await prisma.resident.update({ where: { id }, data: { [spec.column]: key } });
    await removeUpload(existing[spec.column]);
    return getResident(id, tenant);
  } catch (err) {
    await removeUpload(key);
    throw err;
  }
}

export async function clearResidentFile(id, kind, tenant) {
  const spec = FILE_KINDS[kind];
  const existing = await findRow(id, tenant);
  await prisma.resident.update({ where: { id }, data: { [spec.column]: null } });
  await removeUpload(existing[spec.column]);
  return getResident(id, tenant);
}

export async function getResidentFile(id, kind, tenant) {
  const spec = FILE_KINDS[kind];
  const existing = await findRow(id, tenant);
  const key = existing[spec.column];
  if (!key) throw notFound(`No ${spec.label} on file`);
  return { ...fileInfo(key), name: `${existing.lastName}-${kind}`.replace(/[^\w.-]+/g, '_') };
}
