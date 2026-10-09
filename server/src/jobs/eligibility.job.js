import { RENEWAL_WINDOW_DAYS } from '@brgy/shared';
import { Prisma } from '@prisma/client';
import cron from 'node-cron';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { writeAuditLog } from '../services/audit.service.js';
import { addDaysISO, todayISO } from '../utils/dates.js';

/**
 * Nightly eligibility job (spec §10.2), all in one transaction:
 *   1. Apply each type's autoRule (e.g. Senior at age ≥ 60) with a single INSERT … SELECT
 *   2. Mark records past their expiry date as `expired`
 *   3. Re-sync the denormalized residents.sectors array
 *   4. Count renewals due within the reminder window, per barangay
 * A transaction-scoped advisory lock makes concurrent runs (several API instances) a no-op.
 */
const JOB_LOCK_KEY = 727001;
const SQL_OPERATORS = { '>=': '>=', '>': '>', '<=': '<=', '<': '<', '=': '=' };

function ruleCondition(rule, today) {
  const op = Prisma.raw(SQL_OPERATORS[rule.operator] ?? '=');
  switch (rule.field) {
    case 'age':
      return Prisma.sql`date_part('year', age(${today}::date, r.birth_date)) ${op} ${Number(rule.value)}::int`;
    case 'sex':
      return Prisma.sql`r.sex = ${String(rule.value)}`;
    case 'civilStatus':
      return Prisma.sql`r.civil_status = ${String(rule.value)}`;
    default:
      return null;
  }
}

export async function runEligibilityJob({ trigger = 'schedule', userId = null } = {}) {
  const started = Date.now();
  const today = todayISO();
  const until = addDaysISO(today, RENEWAL_WINDOW_DAYS);

  const result = await prisma.$transaction(
    async (tx) => {
      const [{ locked }] = await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(${JOB_LOCK_KEY}::bigint) AS locked`;
      if (!locked) return { skipped: true };

      const autoTagged = {};
      const types = (await tx.eligibilityType.findMany({ where: { isActive: true } })).filter((t) => t.autoRule);
      for (const t of types) {
        const cond = ruleCondition(t.autoRule, today);
        if (!cond) continue;
        autoTagged[t.code] = await tx.$executeRaw`
          INSERT INTO eligibilities (id, barangay_id, resident_id, type, details, status, created_at, updated_at)
          SELECT gen_random_uuid(), r.barangay_id, r.id, ${t.code}, '{"autoTagged": true}'::jsonb, 'active', now(), now()
            FROM residents r
           WHERE r.deleted_at IS NULL AND ${cond}
          ON CONFLICT (resident_id, type) DO NOTHING`;
      }

      const expired = await tx.$executeRaw`
        UPDATE eligibilities SET status = 'expired', updated_at = now()
         WHERE status = 'active' AND expiry_date < ${today}::date`;

      const resynced = await tx.$executeRaw`
        UPDATE residents r SET sectors = s.types
          FROM (SELECT r2.id,
                       ARRAY(SELECT e.type FROM eligibilities e
                              WHERE e.resident_id = r2.id AND e.status IN ('active', 'expired')
                              ORDER BY e.type) AS types
                  FROM residents r2 WHERE r2.deleted_at IS NULL) s
         WHERE r.id = s.id AND r.sectors IS DISTINCT FROM s.types`;

      const due = await tx.$queryRaw`
        SELECT barangay_id::text AS "barangayId", COUNT(*)::int AS n
          FROM eligibilities
         WHERE status = 'active' AND expiry_date BETWEEN ${today}::date AND ${until}::date
         GROUP BY barangay_id`;

      return {
        autoTagged,
        expired,
        sectorsResynced: resynced,
        renewalsDue: due.reduce((sum, r) => sum + r.n, 0),
        barangaysWithRenewals: due.length,
      };
    },
    { timeout: 120_000, maxWait: 10_000 }
  );

  if (result.skipped) {
    console.log('[eligibility-job] skipped: another run holds the lock');
    return result;
  }

  const summary = { date: today, trigger, durationMs: Date.now() - started, ...result };
  console.log('[eligibility-job]', JSON.stringify(summary));
  // One platform-wide audit entry per run that changed something (or was started by a person),
  // so automated changes are traceable without filling the log with no-op runs.
  const changed = Object.values(result.autoTagged).some(Boolean) || result.expired > 0 || result.sectorsResynced > 0;
  if (changed || userId) await writeAuditLog({ module: 'eligibility', action: 'update', userId, newValues: { _meta: { job: 'nightly-eligibility', ...summary } } });
  return summary;
}

export function scheduleEligibilityJob() {
  if (env.ELIGIBILITY_CRON === 'off') {
    console.log('[eligibility-job] disabled (ELIGIBILITY_CRON=off)');
    return;
  }
  if (!cron.validate(env.ELIGIBILITY_CRON)) {
    console.error(`[eligibility-job] invalid ELIGIBILITY_CRON "${env.ELIGIBILITY_CRON}" — job not scheduled`);
    return;
  }
  const run = (trigger) => runEligibilityJob({ trigger }).catch((err) => console.error('[eligibility-job] failed', err));
  cron.schedule(env.ELIGIBILITY_CRON, () => run('schedule'), { timezone: env.JOB_TIMEZONE });
  console.log(`[eligibility-job] scheduled "${env.ELIGIBILITY_CRON}" (${env.JOB_TIMEZONE})`);
  // Catch up shortly after start, in case the server was down at the scheduled time.
  if (env.ELIGIBILITY_JOB_ON_START) setTimeout(() => run('startup'), 15_000).unref();
}
