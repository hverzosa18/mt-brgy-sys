import {
  ageFrom,
  CERTIFICATE_LABELS,
  CERTIFICATE_PREFIX,
  CERTIFICATE_VALIDITY_DAYS,
  CIVIL_STATUS_LABELS,
  INCOME_LABELS,
} from '@brgy/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { addDaysISO, dateToISO, isoToDate, localDate, todayISO } from '../utils/dates.js';
import { badRequest, forbidden, notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';
import { fileInfo } from './storage.service.js';

const fullName = (r) => [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' ');

const listInclude = {
  resident: { select: { id: true, firstName: true, middleName: true, lastName: true, suffix: true } },
  issuedBy: { select: { id: true, name: true } },
};

function toIssuance(row) {
  const { resident, issuedBy, amount, validUntil, ...rest } = row;
  return {
    ...rest,
    amount: amount === null || amount === undefined ? null : Number(amount),
    validUntil: dateToISO(validUntil),
    typeLabel: CERTIFICATE_LABELS[row.type] ?? row.type,
    residentName: resident ? fullName(resident) : null,
    issuedByName: issuedBy?.name ?? null,
  };
}

export async function listIssuances(q, tenant) {
  const words = (q.search ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
  const contains = (v) => ({ contains: v, mode: 'insensitive' });
  const where = {
    AND: [
      tenant.where('barangayId'),
      q.type ? { type: q.type } : {},
      q.residentId ? { residentId: q.residentId } : {},
      ...words.map((w) => ({
        OR: [
          { controlNo: contains(w) },
          { purpose: contains(w) },
          { orNumber: contains(w) },
          { resident: { OR: [{ firstName: contains(w) }, { lastName: contains(w) }] } },
        ],
      })),
    ],
  };
  const [rows, total] = await prisma.$transaction([
    prisma.certificateIssuance.findMany({ where, orderBy: [{ issuedAt: 'desc' }], ...toSkipTake(q), include: listInclude }),
    prisma.certificateIssuance.count({ where }),
  ]);
  return paginated(rows.map(toIssuance), total, q);
}

export async function getIssuance(id, tenant) {
  const row = await prisma.certificateIssuance.findFirst({ where: { AND: [{ id }, tenant.where('barangayId')] }, include: listInclude });
  if (!row) throw notFound('Certificate not found');
  return toIssuance(row);
}

/** Next control no. for this barangay / type / year, e.g. CLR-2026-00042. */
async function nextControlNo(db, barangayId, type, year) {
  const prefix = `${CERTIFICATE_PREFIX[type]}-${year}-`;
  const [row] = await db.$queryRaw`
    SELECT COALESCE(MAX(substring(control_no FROM ${prefix.length + 1}::int)::int), 0) + 1 AS next
      FROM certificate_issuances
     WHERE barangay_id = ${barangayId}::uuid AND control_no LIKE ${`${prefix}%`}
       AND substring(control_no FROM ${prefix.length + 1}::int) ~ '^[0-9]+$'`;
  return `${prefix}${String(row.next).padStart(5, '0')}`;
}

export async function issueCertificate(input, tenant, user) {
  if (!tenant.barangayId) throw forbidden('Certificates are issued by barangay accounts');
  const resident = await prisma.resident.findFirst({
    where: { id: input.residentId, barangayId: tenant.barangayId, deletedAt: null },
    select: { id: true, status: true },
  });
  if (!resident) throw badRequest('Resident not found in this barangay');
  if (resident.status !== 'active') throw badRequest('Certificates can only be issued to active residents');

  const barangay = await prisma.barangay.findUnique({ where: { id: tenant.barangayId }, select: { punongBarangay: true } });
  const today = todayISO();
  const days = CERTIFICATE_VALIDITY_DAYS[input.type];

  // Two clerks issuing at the same moment can race for a number; the unique index decides, we retry.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const row = await prisma.$transaction(async (tx) => {
        const controlNo = await nextControlNo(tx, tenant.barangayId, input.type, today.slice(0, 4));
        return tx.certificateIssuance.create({
          data: {
            barangayId: tenant.barangayId,
            residentId: input.residentId,
            type: input.type,
            controlNo,
            purpose: input.purpose,
            orNumber: input.orNumber,
            amount: input.amount,
            validUntil: days ? isoToDate(addDaysISO(today, days)) : null,
            signatory: barangay?.punongBarangay ?? null,
            issuedById: user.id,
          },
          include: listInclude,
        });
      });
      return toIssuance(row);
    } catch (err) {
      const clash = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!clash || attempt === 4) throw err;
    }
  }
  throw new Error('unreachable');
}

// ─── Data for the printed certificate ───────────────────────────────────

const ORDINAL = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

function cityLine(city) {
  if (/\bcity\b/i.test(city.name)) return city.name;
  return city.type === 'city' ? `City of ${city.name}` : `Municipality of ${city.name}`;
}

function provinceLine(province) {
  if (/^NCR\b|national capital/i.test(province.region) || /^NCR\b/i.test(province.name)) return 'Metro Manila';
  return `Province of ${province.name}`;
}

/** Everything the PDF needs, resolved from the database (never from the request). */
export async function certificateDocument(id, tenant) {
  const row = await prisma.certificateIssuance.findFirst({
    where: { AND: [{ id }, tenant.where('barangayId')] },
    include: {
      issuedBy: { select: { name: true } },
      barangay: {
        select: {
          name: true,
          address: true,
          contact: true,
          punongBarangay: true,
          secretary: true,
          city: { select: { name: true, type: true, province: { select: { name: true, region: true } } } },
        },
      },
      resident: {
        select: {
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
          sex: true,
          birthDate: true,
          civilStatus: true,
          address: true,
          photoUrl: true,
          household: { select: { householdNo: true, purok: true, street: true, monthlyIncomeRange: true, deletedAt: true } },
        },
      },
    },
  });
  if (!row) throw notFound('Certificate not found');

  const r = row.resident;
  const b = row.barangay;
  const household = r.household && !r.household.deletedAt ? r.household : null;
  const issuedISO = new Intl.DateTimeFormat('en-CA', { timeZone: env.JOB_TIMEZONE }).format(row.issuedAt);
  const issued = localDate(issuedISO);
  const photo = r.photoUrl ? fileInfo(r.photoUrl) : null;

  return {
    id: row.id,
    type: row.type,
    title: CERTIFICATE_LABELS[row.type],
    controlNo: row.controlNo,
    purpose: row.purpose,
    orNumber: row.orNumber,
    amount: row.amount === null ? null : Number(row.amount),
    issuedOn: issuedISO,
    issuedDay: ORDINAL(issued.getDate()),
    issuedMonthYear: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(issued),
    validUntil: dateToISO(row.validUntil),
    signatory: row.signatory ?? b.punongBarangay ?? null,
    secretary: b.secretary ?? null,
    issuedByName: row.issuedBy?.name ?? null,
    barangay: {
      name: b.name,
      cityLine: cityLine(b.city),
      provinceLine: provinceLine(b.city.province),
      shortPlace: `Barangay ${b.name}, ${b.city.name}, ${b.city.province.name}`,
      contact: b.contact,
      address: b.address,
    },
    resident: {
      name: fullName(r).toUpperCase(),
      sex: r.sex,
      age: ageFrom(dateToISO(r.birthDate), issued),
      birthDate: dateToISO(r.birthDate),
      civilStatus: CIVIL_STATUS_LABELS[r.civilStatus]?.toLowerCase() ?? null,
      address: r.address || [household?.street, household?.purok].filter(Boolean).join(', ') || null,
      householdNo: household?.householdNo ?? null,
      householdIncome: household?.monthlyIncomeRange ? INCOME_LABELS[household.monthlyIncomeRange] : null,
      // PDFKit embeds JPEG and PNG only.
      photoPath: photo && ['jpg', 'png'].includes(photo.ext) ? photo.path : null,
    },
  };
}
