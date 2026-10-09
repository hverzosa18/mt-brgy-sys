import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { notFound } from '../utils/httpError.js';
import { paginated, toSkipTake } from '../utils/pagination.js';

// ─── Writing ────────────────────────────────────────────────────────────

const SECRET_KEYS = new Set(['password', 'tokenHash', 'token', 'accessToken', 'refreshToken']);
/** JSONB columns whose contents are flattened into `column.key` entries. */
const JSON_COLUMNS = new Set(['profile', 'details']);

const scalar = (value) => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  return value;
};

/**
 * Reduce a record to a flat, JSON-safe snapshot for old/new values:
 * drops secrets, relation objects and `_count`, keeps scalars, dates and scalar arrays.
 */
export function snapshot(record) {
  if (!record || typeof record !== 'object') return null;
  const out = {};
  for (const [key, value] of Object.entries(record)) {
    if (SECRET_KEYS.has(key) || key.startsWith('_')) continue;
    if (JSON_COLUMNS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [k, v] of Object.entries(value)) {
        if (v === null || typeof v !== 'object') out[`${key}.${k}`] = scalar(v);
      }
      continue;
    }
    if (value instanceof Date) out[key] = value.toISOString();
    else if (typeof value === 'bigint') out[key] = value.toString();
    else if (Array.isArray(value)) {
      if (value.every((v) => v === null || typeof v !== 'object')) out[key] = value;
    } else if (value === null || typeof value !== 'object') out[key] = value;
  }
  return out;
}

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Never throws — an audit failure must not break the user's request, but it is logged loudly. */
export async function writeAuditLog(entry) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: isUuid(entry.userId) ? entry.userId : null,
        barangayId: isUuid(entry.barangayId) ? entry.barangayId : null,
        module: entry.module,
        action: entry.action,
        recordId: isUuid(entry.recordId) ? entry.recordId : null,
        oldValues: entry.oldValues ?? Prisma.DbNull,
        newValues: entry.newValues ?? Prisma.DbNull,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] failed to write audit log', { module: entry.module, action: entry.action }, err);
  }
}

/** Spec §6.4 — every /auth/login attempt, successful or not. */
export async function writeLoginLog(entry) {
  try {
    await prisma.loginLog.create({
      data: {
        email: String(entry.email ?? '').slice(0, 320),
        userId: isUuid(entry.userId) ? entry.userId : null,
        barangayId: isUuid(entry.barangayId) ? entry.barangayId : null,
        status: entry.status,
        reason: entry.reason ?? null,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] failed to write login log', err);
  }
}

// ─── Reading ────────────────────────────────────────────────────────────

const range = (q) =>
  q.from || q.to ? { createdAt: { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) } } : {};

/** Resolve a free-text search to matching user ids (name or email). */
async function userIdsMatching(search) {
  if (!search) return null;
  const users = await prisma.user.findMany({
    where: { OR: [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] },
    select: { id: true },
    take: 500,
  });
  return users.map((u) => u.id);
}

/** Attach { user, barangay } summaries (no FKs on log tables, so join in code). */
export async function enrich(rows) {
  const userIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  const brgyIds = [...new Set(rows.map((r) => r.barangayId).filter(Boolean))];
  const [users, barangays] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true, role: true, deletedAt: true } })
      : [],
    brgyIds.length
      ? prisma.barangay.findMany({
          where: { id: { in: brgyIds } },
          select: { id: true, name: true, city: { select: { name: true } } },
        })
      : [],
  ]);
  const u = new Map(users.map((x) => [x.id, x]));
  const b = new Map(barangays.map((x) => [x.id, { id: x.id, name: x.name, city: x.city.name }]));
  return rows.map((r) => ({ ...r, user: u.get(r.userId) ?? null, barangay: b.get(r.barangayId) ?? null }));
}

/** Where-clause shared by the list and the CSV export. */
export async function auditWhere(q, tenant) {
  const ids = await userIdsMatching(q.search);
  return {
    AND: [
      tenant.where('barangayId'),
      range(q),
      q.module ? { module: { in: q.module } } : {},
      q.action ? { action: { in: q.action } } : {},
      q.userId ? { userId: q.userId } : {},
      tenant.isSuperAdmin && q.barangayId ? { barangayId: q.barangayId } : {},
      q.recordId ? { recordId: q.recordId } : {},
      ids ? { OR: [{ userId: { in: ids } }, ...(isUuid(q.search) ? [{ recordId: q.search }] : [])] } : {},
    ],
  };
}

export async function listAuditLogs(q, tenant) {
  const where = await auditWhere(q, tenant);
  const [data, total] = await prisma.$transaction([
    prisma.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...toSkipTake(q) }),
    prisma.auditLog.count({ where }),
  ]);
  return paginated(await enrich(data), total, q);
}

export async function getAuditLog(id, tenant) {
  const row = await prisma.auditLog.findFirst({ where: { AND: [{ id: BigInt(id) }, tenant.where('barangayId')] } });
  if (!row) throw notFound('Audit entry not found');
  const [enriched] = await enrich([row]);
  return enriched;
}

/** Where-clause shared by the list and the CSV export. */
export function loginWhere(q, tenant) {
  return {
    AND: [
      tenant.where('barangayId'),
      range(q),
      q.status ? { status: q.status } : {},
      q.userId ? { userId: q.userId } : {},
      tenant.isSuperAdmin && q.barangayId ? { barangayId: q.barangayId } : {},
      q.search ? { email: { contains: q.search, mode: 'insensitive' } } : {},
    ],
  };
}

export async function listLoginLogs(q, tenant) {
  const where = loginWhere(q, tenant);
  const [data, total] = await prisma.$transaction([
    prisma.loginLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...toSkipTake(q) }),
    prisma.loginLog.count({ where }),
  ]);
  return paginated(await enrich(data), total, q);
}

/**
 * "All Activity" tab — audit_logs and login_logs merged chronologically in SQL,
 * so pagination stays correct across both tables.
 */
export async function listActivity(q, tenant) {
  const conds = [];
  if (!tenant.isSuperAdmin) conds.push(Prisma.sql`barangay_id = ${tenant.barangayId}::uuid`);
  else if (q.barangayId) conds.push(Prisma.sql`barangay_id = ${q.barangayId}::uuid`);
  if (q.userId) conds.push(Prisma.sql`user_id = ${q.userId}::uuid`);
  // created_at is stored as UTC `timestamp`; compare in UTC regardless of session TimeZone.
  if (q.from) conds.push(Prisma.sql`created_at >= (${q.from.toISOString()}::timestamptz AT TIME ZONE 'UTC')`);
  if (q.to) conds.push(Prisma.sql`created_at <= (${q.to.toISOString()}::timestamptz AT TIME ZONE 'UTC')`);
  const ids = await userIdsMatching(q.search);
  if (ids) conds.push(ids.length ? Prisma.sql`user_id IN (${Prisma.join(ids.map((i) => Prisma.sql`${i}::uuid`))})` : Prisma.sql`FALSE`);
  const where = conds.length ? Prisma.join(conds, ' AND ') : Prisma.sql`TRUE`;

  const union = Prisma.sql`
    SELECT 'audit'::text AS kind, id, created_at, user_id, barangay_id,
           module::text AS module, action::text AS action, record_id,
           NULL::text AS email, NULL::text AS status, NULL::text AS reason,
           (old_values IS NOT NULL OR new_values IS NOT NULL) AS has_changes,
           ip_address, user_agent
      FROM audit_logs WHERE ${where}
    UNION ALL
    SELECT 'login'::text, id, created_at, user_id, barangay_id,
           'auth', CASE status WHEN 'success' THEN 'login' ELSE 'login_failed' END, NULL::uuid,
           email, status::text, reason, FALSE,
           ip_address, user_agent
      FROM login_logs WHERE ${where}`;

  const { skip, take } = toSkipTake(q);
  const [rows, [{ total }]] = await Promise.all([
    prisma.$queryRaw`SELECT * FROM (${union}) AS activity ORDER BY created_at DESC, id DESC LIMIT ${take} OFFSET ${skip}`,
    prisma.$queryRaw`SELECT COUNT(*)::int AS total FROM (${union}) AS activity`,
  ]);

  const data = rows.map((r) => ({
    key: `${r.kind}-${r.id}`,
    kind: r.kind,
    id: r.id,
    createdAt: r.created_at,
    userId: r.user_id,
    barangayId: r.barangay_id,
    module: r.module,
    action: r.action,
    recordId: r.record_id,
    email: r.email,
    status: r.status,
    reason: r.reason,
    hasChanges: r.has_changes,
    ipAddress: r.ip_address,
    userAgent: r.user_agent,
  }));
  return paginated(await enrich(data), total, q);
}
