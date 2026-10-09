import {
  AUDIT_ACTION_LABELS,
  AUDIT_MODULE_LABELS,
  CIVIL_STATUS_LABELS,
  DWELLING_LABELS,
  EDUCATION_LABELS,
  ELECTRICITY_LABELS,
  EMPLOYMENT_LABELS,
  EXPORT_MAX_ROWS,
  INCOME_LABELS,
  RELATIONSHIP_LABELS,
  RESIDENT_STATUS_LABELS,
  SEX_LABELS,
  WATER_LABELS,
} from '@brgy/shared';
import { prisma } from '../db/prisma.js';
import { dateToISO, todayISO } from '../utils/dates.js';
import { auditWhere, enrich, loginWhere } from './audit.service.js';
import { eligibilityWhere, residentSummary, toEligibility } from './eligibility.service.js';
import { householdWhere } from './household.service.js';
import { residentWhere, toResident } from './resident.service.js';

const BATCH = 1000;

// ─── CSV encoding ───────────────────────────────────────────────────────

/** RFC 4180 quoting + spreadsheet formula-injection guard (cells starting with = + - @ tab CR). */
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvLine = (cells) => `${cells.map(csvCell).join(',')}\r\n`;

/**
 * Streams rows to `res` as CSV, fetching in id-ordered batches (keyset pagination) so memory
 * stays flat for large barangays. Returns the number of data rows written.
 */
async function streamCsv(res, { filename, columns, fetchBatch }) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.write('﻿'); // BOM so Excel opens UTF-8 (ñ, é) correctly
  res.write(csvLine(columns.map((c) => c.header)));

  let cursor = null;
  let count = 0;
  while (count < EXPORT_MAX_ROWS) {
    const rows = await fetchBatch(cursor, Math.min(BATCH, EXPORT_MAX_ROWS - count));
    if (!rows.length) break;
    let chunk = '';
    for (const row of rows) chunk += csvLine(columns.map((c) => c.value(row)));
    count += rows.length;
    cursor = rows[rows.length - 1].id;
    if (!res.write(chunk)) await new Promise((resolve) => res.once('drain', resolve));
    if (rows.length < BATCH) break;
  }
  res.end();
  return count;
}

/** Keyset pagination helper for Prisma findMany (id-ordered). */
const page = (cursor, take) => ({ take, ...(cursor && { cursor: { id: cursor }, skip: 1 }), orderBy: { id: 'asc' } });

const stamp = () => todayISO();
const yesNo = (v) => (v === true ? 'Yes' : v === false ? 'No' : '');

// ─── Datasets ───────────────────────────────────────────────────────────

export async function exportResidents(res, q, tenant, { labelOf }) {
  const where = residentWhere(q, tenant);
  return streamCsv(res, {
    filename: `residents-${stamp()}.csv`,
    columns: [
      { header: 'Last name', value: (r) => r.lastName },
      { header: 'First name', value: (r) => r.firstName },
      { header: 'Middle name', value: (r) => r.middleName },
      { header: 'Suffix', value: (r) => r.suffix },
      { header: 'Sex', value: (r) => SEX_LABELS[r.sex] ?? r.sex },
      { header: 'Birth date', value: (r) => r.birthDate },
      { header: 'Age', value: (r) => r.age },
      { header: 'Civil status', value: (r) => CIVIL_STATUS_LABELS[r.civilStatus] },
      { header: 'Contact', value: (r) => r.contact },
      { header: 'Email', value: (r) => r.email },
      { header: 'Address', value: (r) => r.address },
      { header: 'Household no.', value: (r) => r.household?.householdNo },
      { header: 'Purok', value: (r) => r.household?.purok },
      { header: 'Relationship to head', value: (r) => RELATIONSHIP_LABELS[r.relationshipToHead] },
      { header: 'Education', value: (r) => EDUCATION_LABELS[r.education] },
      { header: 'Occupation', value: (r) => r.occupation },
      { header: 'Employment', value: (r) => EMPLOYMENT_LABELS[r.profile?.employmentStatus] },
      { header: 'Monthly income', value: (r) => INCOME_LABELS[r.profile?.incomeBracket] },
      { header: 'Registered voter', value: (r) => yesNo(r.profile?.isRegisteredVoter) },
      { header: 'Precinct no.', value: (r) => r.profile?.precinctNo },
      { header: 'Sectors', value: (r) => r.sectors.map(labelOf).join('; ') },
      { header: 'Status', value: (r) => RESIDENT_STATUS_LABELS[r.status] },
      { header: 'Registered on', value: (r) => dateToISO(r.createdAt) },
      { header: 'Resident ID', value: (r) => r.id },
    ],
    fetchBatch: async (cursor, take) => {
      const rows = await prisma.resident.findMany({
        where,
        ...page(cursor, take),
        include: { household: { select: { householdNo: true, purok: true, deletedAt: true } } },
      });
      return rows.map((r) => ({ ...toResident({ ...r, household: undefined }), household: r.household?.deletedAt ? null : r.household }));
    },
  });
}

export async function exportHouseholds(res, q, tenant) {
  const where = householdWhere(q, tenant);
  const head = (h) => (h.head ? [h.head.firstName, h.head.middleName, h.head.lastName, h.head.suffix].filter(Boolean).join(' ') : '');
  return streamCsv(res, {
    filename: `households-${stamp()}.csv`,
    columns: [
      { header: 'Household no.', value: (h) => h.householdNo },
      { header: 'Purok', value: (h) => h.purok },
      { header: 'Street', value: (h) => h.street },
      { header: 'Landmark', value: (h) => h.landmark },
      { header: 'Head', value: head },
      { header: 'Members', value: (h) => h._count.members },
      { header: 'Dwelling', value: (h) => DWELLING_LABELS[h.dwellingType] },
      { header: 'Water source', value: (h) => WATER_LABELS[h.waterSource] },
      { header: 'Electricity', value: (h) => ELECTRICITY_LABELS[h.electricitySource] },
      { header: 'Monthly income', value: (h) => INCOME_LABELS[h.monthlyIncomeRange] },
      { header: 'Registered on', value: (h) => dateToISO(h.createdAt) },
      { header: 'Household ID', value: (h) => h.id },
    ],
    fetchBatch: (cursor, take) =>
      prisma.household.findMany({
        where,
        ...page(cursor, take),
        include: {
          head: { select: { firstName: true, middleName: true, lastName: true, suffix: true } },
          _count: { select: { members: { where: { deletedAt: null } } } },
        },
      }),
  });
}

export async function exportEligibilities(res, q, tenant, { labelOf }) {
  const today = todayISO();
  const where = eligibilityWhere(q, tenant, today);
  return streamCsv(res, {
    filename: `eligibility-${stamp()}.csv`,
    columns: [
      { header: 'Last name', value: (e) => e.resident?.lastName },
      { header: 'First name', value: (e) => e.resident?.firstName },
      { header: 'Age', value: (e) => e.resident?.age },
      { header: 'Sector', value: (e) => labelOf(e.type) },
      { header: 'ID number', value: (e) => e.idNumber },
      { header: 'Issued', value: (e) => e.issuedDate },
      { header: 'Expiry', value: (e) => e.expiryDate },
      { header: 'Status', value: (e) => e.effectiveStatus },
      { header: 'Days to expiry', value: (e) => e.daysToExpiry },
      { header: 'Automatic', value: (e) => yesNo(Boolean(e.details?.autoTagged)) },
      { header: 'Details', value: (e) => Object.entries(e.details ?? {}).filter(([k, v]) => k !== 'autoTagged' && v !== null && v !== '').map(([k, v]) => `${k}: ${v}`).join('; ') },
      { header: 'Documents', value: (e) => e.documentCount },
      { header: 'Household no.', value: (e) => e.resident?.household?.householdNo },
      { header: 'Record ID', value: (e) => e.id },
    ],
    fetchBatch: async (cursor, take) => {
      const rows = await prisma.eligibility.findMany({
        where,
        ...page(cursor, take),
        include: { resident: { select: residentSummary }, eligibilityType: { select: { label: true } } },
      });
      return rows.map((r) => toEligibility(r, today));
    },
  });
}

const changedFields = (row) => {
  const keys = new Set([...Object.keys(row.oldValues ?? {}), ...Object.keys(row.newValues ?? {})]);
  return [...keys]
    .filter((k) => k !== 'updatedAt' && JSON.stringify(row.oldValues?.[k]) !== JSON.stringify(row.newValues?.[k]))
    .join('; ');
};

export async function exportAuditLogs(res, q, tenant) {
  const where = await auditWhere(q, tenant);
  return streamCsv(res, {
    filename: `audit-log-${stamp()}.csv`,
    columns: [
      { header: 'Time (UTC)', value: (r) => r.createdAt },
      { header: 'User', value: (r) => r.user?.name },
      { header: 'Email', value: (r) => r.user?.email },
      { header: 'Module', value: (r) => AUDIT_MODULE_LABELS[r.module] ?? r.module },
      { header: 'Action', value: (r) => AUDIT_ACTION_LABELS[r.action] ?? r.action },
      { header: 'Record ID', value: (r) => r.recordId },
      { header: 'Barangay', value: (r) => r.barangay?.name },
      { header: 'Changed fields', value: changedFields },
      { header: 'Old values (JSON)', value: (r) => (r.oldValues ? JSON.stringify(r.oldValues) : '') },
      { header: 'New values (JSON)', value: (r) => (r.newValues ? JSON.stringify(r.newValues) : '') },
      { header: 'IP address', value: (r) => r.ipAddress },
      { header: 'User agent', value: (r) => r.userAgent },
    ],
    // BigInt ids: keyset on id descending would need a BigInt cursor; ascending id order is chronological.
    fetchBatch: async (cursor, take) =>
      enrich(await prisma.auditLog.findMany({ where, ...page(cursor, take) })),
  });
}

export async function exportLoginLogs(res, q, tenant) {
  const where = loginWhere(q, tenant);
  return streamCsv(res, {
    filename: `login-log-${stamp()}.csv`,
    columns: [
      { header: 'Time (UTC)', value: (r) => r.createdAt },
      { header: 'Email', value: (r) => r.email },
      { header: 'User', value: (r) => r.user?.name },
      { header: 'Result', value: (r) => r.status },
      { header: 'Reason', value: (r) => r.reason },
      { header: 'Barangay', value: (r) => r.barangay?.name },
      { header: 'IP address', value: (r) => r.ipAddress },
      { header: 'User agent', value: (r) => r.userAgent },
    ],
    fetchBatch: async (cursor, take) => enrich(await prisma.loginLog.findMany({ where, ...page(cursor, take) })),
  });
}
