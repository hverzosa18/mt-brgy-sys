import { z } from 'zod';
import { AUDIT_ACTIONS, AUDIT_MODULES, LOGIN_STATUSES } from '../constants.js';
import { paginationQuery, uuid } from './common.js';

/** Accepts `module=user` or `module=province,city,barangay`. */
const csvEnum = (values) =>
  z
    .string()
    .trim()
    .transform((s) => s.split(',').map((v) => v.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).min(1));

const dateRange = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
};

export const auditListQuery = paginationQuery.extend({
  ...dateRange,
  module: csvEnum(AUDIT_MODULES).optional(),
  action: csvEnum(AUDIT_ACTIONS).optional(),
  userId: uuid.optional(),
  barangayId: uuid.optional(),
  recordId: uuid.optional(),
});

export const loginLogQuery = paginationQuery.extend({
  ...dateRange,
  status: z.enum(LOGIN_STATUSES).optional(),
  userId: uuid.optional(),
  barangayId: uuid.optional(),
});

export const activityQuery = paginationQuery.extend({
  ...dateRange,
  userId: uuid.optional(),
  barangayId: uuid.optional(),
});

export const auditIdParam = z.object({ id: z.string().regex(/^\d+$/, 'Invalid id') });
