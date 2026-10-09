import path from 'node:path';
import {
  ageFrom,
  matchesAutoRule,
  MAX_ELIGIBILITY_DOCUMENTS,
  RENEWAL_WINDOW_DAYS,
  SECTOR_COUNTING_STATES,
  VALID_ID_MIME_TYPES,
} from '@brgy/shared';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { addDaysISO, dateToISO, daysBetween, isoToDate, localDate, todayISO } from '../utils/dates.js';
import { badRequest, conflict, forbidden, HttpError, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';
import { fileInfo, removeUpload, saveUpload } from './storage.service.js';

const jsonOrNull = (v) => (v === null || v === undefined ? Prisma.DbNull : v);

// ═══ Eligibility types (configurable sectors) ═══════════════════════════

export async function listTypes({ includeInactive = false } = {}) {
  const rows = await prisma.eligibilityType.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    include: { _count: { select: { eligibilities: true } } },
  });
  return rows.map(({ _count, ...t }) => ({ ...t, detailFields: t.detailFields ?? [], usage: _count.eligibilities }));
}

export async function getType(code) {
  const t = await prisma.eligibilityType.findUnique({ where: { code } });
  if (!t) throw notFound('Eligibility type not found');
  return { ...t, detailFields: t.detailFields ?? [] };
}

export async function createType(input) {
  const exists = await prisma.eligibilityType.findUnique({ where: { code: input.code } });
  if (exists) throw conflict(`An eligibility type with code "${input.code}" already exists`);
  await prisma.eligibilityType.create({
    data: { ...input, autoRule: jsonOrNull(input.autoRule), detailFields: input.detailFields ?? [] },
  });
  return getType(input.code);
}

export async function updateType(code, input) {
  await getType(code);
  const data = { ...input };
  if ('autoRule' in input) data.autoRule = jsonOrNull(input.autoRule);
  await prisma.eligibilityType.update({ where: { code }, data });
  return getType(code);
}

// ═══ Shapes & validation ════════════════════════════════════════════════

export const residentSummary = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  birthDate: true,
  sex: true,
  civilStatus: true,
  status: true,
  contact: true,
  deletedAt: true,
  household: { select: { id: true, householdNo: true, purok: true } },
};

const docId = (key) => path.basename(key, path.extname(key));

/** API shape. `effectiveStatus` reflects an expiry that passed before the nightly job ran. */
export function toEligibility(row, today = todayISO()) {
  if (!row) return row;
  const { resident, eligibilityType, documents = [], ...rest } = row;
  const expiryDate = dateToISO(row.expiryDate);
  const lapsed = row.status === 'active' && expiryDate && expiryDate < today;
  const fullName = resident ? [resident.firstName, resident.middleName, resident.lastName, resident.suffix].filter(Boolean).join(' ') : null;
  return {
    ...rest,
    issuedDate: dateToISO(row.issuedDate),
    expiryDate,
    details: row.details ?? {},
    effectiveStatus: lapsed ? 'expired' : row.status,
    daysToExpiry: expiryDate ? daysBetween(today, expiryDate) : null,
    typeLabel: eligibilityType?.label ?? row.type,
    residentName: fullName,
    documentCount: documents.length,
    documents: documents.map((key) => ({ id: docId(key), ext: path.extname(key).slice(1) })),
    ...(resident && {
      resident: {
        id: resident.id,
        fullName,
        lastName: resident.lastName,
        firstName: resident.firstName,
        sex: resident.sex,
        age: resident.birthDate ? ageFrom(dateToISO(resident.birthDate)) : null,
        status: resident.status,
        contact: resident.contact,
        household: resident.household,
      },
    }),
  };
}

/** Only `active` or `revoked` can be requested; an expiry in the past makes it `expired`. */
function resolveStatus(requested, expiryISO, today = todayISO()) {
  if (requested === 'revoked') return 'revoked';
  return expiryISO && expiryISO < today ? 'expired' : 'active';
}

/** Validates `details` against the type's detailFields; unknown keys are dropped. */
function cleanDetails(type, details = {}, keep = {}) {
  const shape = {};
  for (const f of type.detailFields ?? []) {
    if (f.type === 'number') {
      shape[f.key] = z
        .union([z.coerce.number().min(0, 'Must be 0 or more').max(1e9), z.literal(''), z.null()])
        .optional()
        .transform((v) => (v === '' || v === undefined ? null : v));
    } else if (f.type === 'select') {
      const values = (f.options ?? []).map((o) => o.value);
      shape[f.key] = z
        .union([z.string().refine((v) => values.includes(v), 'Choose one of the listed options'), z.literal(''), z.null()])
        .optional()
        .transform((v) => (v === '' || v === undefined ? null : v));
    } else {
      shape[f.key] = z
        .union([z.string().trim().max(200), z.null()])
        .optional()
        .transform((v) => (v ? v : null));
    }
  }
  const parsed = z.object({ details: z.object(shape) }).parse({ details });
  // Internal flags (e.g. autoTagged) survive edits.
  return { ...keep, ...parsed.details };
}

const internalFlags = (details) => (details?.autoTagged ? { autoTagged: true } : {});

// ═══ Sector sync & auto rules (spec §10.1) ═══════════════════════════════

/** residents.sectors ← codes of the resident's active/expired eligibility records. */
export async function syncResidentSectors(db, residentId) {
  const rows = await db.eligibility.findMany({
    where: { residentId, status: { in: SECTOR_COUNTING_STATES } },
    select: { type: true },
    orderBy: { type: 'asc' },
  });
  await db.resident.update({ where: { id: residentId }, data: { sectors: rows.map((r) => r.type) } });
}

/**
 * Runs every active type's autoRule against one resident (called whenever a resident is saved).
 * Adds missing auto records; removes auto records that no longer apply, unless staff have since
 * added an ID number or documents. Then re-syncs residents.sectors.
 */
export async function applyAutoRules(db, resident) {
  const types = (await db.eligibilityType.findMany({ where: { isActive: true } })).filter((t) => t.autoRule);
  const today = todayISO();
  const birthISO = typeof resident.birthDate === 'string' ? resident.birthDate : dateToISO(resident.birthDate);
  const facts = { age: ageFrom(birthISO, localDate(today)), sex: resident.sex, civilStatus: resident.civilStatus };

  for (const t of types) {
    const match = matchesAutoRule(t.autoRule, facts);
    const existing = await db.eligibility.findUnique({ where: { residentId_type: { residentId: resident.id, type: t.code } } });
    if (match && !existing) {
      await db.eligibility.create({
        data: { barangayId: resident.barangayId, residentId: resident.id, type: t.code, status: 'active', details: { autoTagged: true } },
      });
    } else if (!match && existing?.details?.autoTagged && !existing.idNumber && existing.documents.length === 0) {
      await db.eligibility.delete({ where: { id: existing.id } });
    }
  }
  await syncResidentSectors(db, resident.id);
}

// ═══ Records ═════════════════════════════════════════════════════════════

const contains = (v) => ({ contains: v, mode: 'insensitive' });

function statusWhere(status, today, until) {
  const t = isoToDate(today);
  switch (status) {
    case 'active':
      return { status: 'active', OR: [{ expiryDate: null }, { expiryDate: { gte: t } }] };
    case 'expired':
      return { OR: [{ status: 'expired' }, { status: 'active', expiryDate: { lt: t } }] };
    case 'revoked':
      return { status: 'revoked' };
    case 'expiring':
      return { status: 'active', expiryDate: { gte: t, lte: isoToDate(until) } };
    default:
      return {};
  }
}

const ORDER = {
  name: [{ resident: { lastName: 'asc' } }, { resident: { firstName: 'asc' } }, { type: 'asc' }],
  expiry: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { resident: { lastName: 'asc' } }],
  newest: [{ createdAt: 'desc' }],
};

/** Where-clause shared by the list and the CSV export. */
export function eligibilityWhere(q, tenant, today = todayISO()) {
  const until = addDaysISO(today, q.withinDays);
  const words = (q.search ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
  return {
    AND: [
      tenant.where('barangayId'),
      // Sector lists show living, current residents; a single resident's panel shows everything.
      q.residentId ? { residentId: q.residentId, resident: { deletedAt: null } } : { resident: { deletedAt: null, status: 'active' } },
      tenant.isSuperAdmin && q.barangayId ? { barangayId: q.barangayId } : {},
      q.type ? { type: { in: q.type } } : {},
      statusWhere(q.status, today, until),
      q.missingId === 'true' ? { idNumber: null, status: { in: SECTOR_COUNTING_STATES } } : {},
      ...words.map((w) => ({
        OR: [
          { idNumber: contains(w) },
          { resident: { OR: [{ firstName: contains(w) }, { middleName: contains(w) }, { lastName: contains(w) }] } },
        ],
      })),
    ],
  };
}

export async function listEligibilities(q, tenant) {
  const today = todayISO();
  const where = eligibilityWhere(q, tenant, today);
  const [rows, total] = await prisma.$transaction([
    prisma.eligibility.findMany({
      where,
      orderBy: ORDER[q.sort],
      ...toSkipTake(q),
      include: { resident: { select: residentSummary }, eligibilityType: { select: { label: true } } },
    }),
    prisma.eligibility.count({ where }),
  ]);
  return paginated(rows.map((r) => toEligibility(r, today)), total, q);
}

async function findRow(id, tenant, db = prisma) {
  const row = await db.eligibility.findFirst({
    where: { AND: [{ id }, tenant.where('barangayId')] },
    include: { resident: { select: residentSummary }, eligibilityType: true },
  });
  if (!row) throw notFound('Eligibility record not found');
  return row;
}

export const getEligibility = async (id, tenant) => toEligibility(await findRow(id, tenant));

export async function createEligibility(input, tenant) {
  if (!tenant.barangayId) throw forbidden('Eligibility records are entered by barangay accounts');
  const type = await prisma.eligibilityType.findUnique({ where: { code: input.type } });
  if (!type || !type.isActive) throw badRequest('Unknown or inactive eligibility type');

  const resident = await prisma.resident.findFirst({
    where: { id: input.residentId, barangayId: tenant.barangayId, deletedAt: null },
    select: { id: true },
  });
  if (!resident) throw badRequest('Resident not found in this barangay');

  const existing = await prisma.eligibility.findUnique({
    where: { residentId_type: { residentId: input.residentId, type: input.type } },
    select: { id: true },
  });
  if (existing) {
    throw new HttpError(409, `This resident already has a ${type.label} record. Edit that one instead.`, {
      code: 'already_exists',
      eligibilityId: existing.id,
    });
  }

  const id = await prisma.$transaction(async (tx) => {
    const row = await tx.eligibility.create({
      data: {
        barangayId: tenant.barangayId,
        residentId: input.residentId,
        type: input.type,
        idNumber: input.idNumber,
        issuedDate: isoToDate(input.issuedDate),
        expiryDate: isoToDate(input.expiryDate),
        status: resolveStatus(input.status, input.expiryDate),
        details: cleanDetails(type, input.details),
      },
    });
    await syncResidentSectors(tx, input.residentId);
    return row.id;
  });
  return getEligibility(id, tenant);
}

export async function updateEligibility(id, input, tenant) {
  const row = await findRow(id, tenant);
  const expiryISO = 'expiryDate' in input ? input.expiryDate : dateToISO(row.expiryDate);
  const issuedISO = 'issuedDate' in input ? input.issuedDate : dateToISO(row.issuedDate);
  if (issuedISO && expiryISO && expiryISO < issuedISO) throw badRequest('Expiry must be after the issue date');
  const requested = input.status ?? (row.status === 'revoked' ? 'revoked' : 'active');

  await prisma.$transaction(async (tx) => {
    await tx.eligibility.update({
      where: { id },
      data: {
        ...('idNumber' in input && { idNumber: input.idNumber }),
        ...('issuedDate' in input && { issuedDate: isoToDate(input.issuedDate) }),
        ...('expiryDate' in input && { expiryDate: isoToDate(input.expiryDate) }),
        ...(input.details && { details: cleanDetails(row.eligibilityType, input.details, internalFlags(row.details)) }),
        status: resolveStatus(requested, expiryISO),
      },
    });
    await syncResidentSectors(tx, row.residentId);
  });
  return getEligibility(id, tenant);
}

/**
 * Removes a record (spec §7.3). Auto-tagged records that still apply would simply be re-created,
 * so those must be revoked instead.
 */
export async function deleteEligibility(id, tenant) {
  const row = await findRow(id, tenant);
  const rule = row.eligibilityType.isActive ? row.eligibilityType.autoRule : null;
  if (rule && row.resident) {
    const facts = {
      age: ageFrom(dateToISO(row.resident.birthDate), localDate(todayISO())),
      sex: row.resident.sex,
      civilStatus: row.resident.civilStatus,
    };
    if (matchesAutoRule(rule, facts)) {
      throw badRequest(`${row.eligibilityType.label} is assigned automatically. Mark the record as revoked instead of deleting it.`);
    }
  }
  await prisma.$transaction(async (tx) => {
    await tx.eligibility.delete({ where: { id } });
    await syncResidentSectors(tx, row.residentId);
  });
  for (const key of row.documents) await removeUpload(key);
}

// ─── Documents ──────────────────────────────────────────────────────────

export async function addDocument(id, file, tenant) {
  const row = await findRow(id, tenant);
  if (row.documents.length >= MAX_ELIGIBILITY_DOCUMENTS) {
    throw badRequest(`Up to ${MAX_ELIGIBILITY_DOCUMENTS} documents per record`);
  }
  const key = await saveUpload(file, { folder: `eligibility/${row.barangayId}/${row.id}`, allowed: VALID_ID_MIME_TYPES });
  try {
    await prisma.eligibility.update({ where: { id }, data: { documents: { push: key } } });
  } catch (err) {
    await removeUpload(key);
    throw err;
  }
  return getEligibility(id, tenant);
}

export async function removeDocument(id, documentId, tenant) {
  const row = await findRow(id, tenant);
  const key = row.documents.find((k) => docId(k) === documentId);
  if (!key) throw notFound('Document not found');
  await prisma.eligibility.update({ where: { id }, data: { documents: row.documents.filter((k) => k !== key) } });
  await removeUpload(key);
  return getEligibility(id, tenant);
}

export async function getDocument(id, documentId, tenant) {
  const row = await findRow(id, tenant);
  const index = row.documents.findIndex((k) => docId(k) === documentId);
  if (index === -1) throw notFound('Document not found');
  return { ...fileInfo(row.documents[index]), name: `${row.type}-${row.resident?.lastName ?? 'resident'}-${index + 1}`.replace(/[^\w.-]+/g, '_') };
}

// ─── Sector dashboard ───────────────────────────────────────────────────

/** Per-type counts for the caller's barangay (or the whole platform for super admins). */
export async function eligibilitySummary(tenant, { barangayId } = {}) {
  const today = todayISO();
  const until = addDaysISO(today, RENEWAL_WINDOW_DAYS);
  const validId = /^[0-9a-f-]{36}$/i.test(barangayId ?? '') ? barangayId : null;
  const scope = tenant.barangayId ?? validId;
  const rows = await prisma.$queryRaw`
    SELECT e.type,
           COUNT(*) FILTER (WHERE e.status IN ('active', 'expired'))::int AS total,
           COUNT(*) FILTER (WHERE e.status = 'active' AND (e.expiry_date IS NULL OR e.expiry_date >= ${today}::date))::int AS active,
           COUNT(*) FILTER (WHERE e.status = 'active' AND e.expiry_date BETWEEN ${today}::date AND ${until}::date)::int AS expiring,
           COUNT(*) FILTER (WHERE e.status = 'expired' OR (e.status = 'active' AND e.expiry_date < ${today}::date))::int AS expired,
           COUNT(*) FILTER (WHERE e.status IN ('active', 'expired') AND e.id_number IS NULL)::int AS missing_id,
           COUNT(*) FILTER (WHERE e.status = 'revoked')::int AS revoked
      FROM eligibilities e
      JOIN residents r ON r.id = e.resident_id AND r.deleted_at IS NULL AND r.status = 'active'
     WHERE ${scope ? Prisma.sql`e.barangay_id = ${scope}::uuid` : Prisma.sql`TRUE`}
     GROUP BY e.type`;
  const byType = new Map(rows.map((r) => [r.type, r]));
  const types = await listTypes();
  return types.map((t) => {
    const r = byType.get(t.code) ?? {};
    return {
      code: t.code,
      label: t.label,
      automatic: Boolean(t.autoRule),
      total: r.total ?? 0,
      active: r.active ?? 0,
      expiring: r.expiring ?? 0,
      expired: r.expired ?? 0,
      missingId: r.missing_id ?? 0,
      revoked: r.revoked ?? 0,
    };
  });
}

/** Renewal reminders (spec §10.2): records due within the window, soonest first. */
export async function upcomingRenewals(barangayId, limit = 5) {
  const today = todayISO();
  const rows = await prisma.eligibility.findMany({
    where: {
      barangayId,
      status: 'active',
      expiryDate: { gte: isoToDate(today), lte: isoToDate(addDaysISO(today, RENEWAL_WINDOW_DAYS)) },
      resident: { deletedAt: null, status: 'active' },
    },
    orderBy: { expiryDate: 'asc' },
    take: limit,
    include: { resident: { select: residentSummary }, eligibilityType: { select: { label: true } } },
  });
  return rows.map((r) => toEligibility(r, today));
}
