import { z } from 'zod';
import { RECORD_STATUS_VALUES, ROLE_VALUES } from '../constants.js';
import { paginationQuery, requiredText, uuid } from './common.js';
import { passwordSchema } from './auth.js';

const baseUser = z.object({
  name: requiredText('Name', 150),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  role: z.enum(ROLE_VALUES, { required_error: 'Role is required' }),
  barangayId: uuid.nullish(),
  status: z.enum(RECORD_STATUS_VALUES).default('active'),
});

/** super_admin has no barangay; every other role must have one. */
const roleBarangayRule = (data, ctx) => {
  if (data.role === undefined) return;
  if (data.role === 'super_admin' && data.barangayId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['barangayId'], message: 'Super admins are not assigned to a barangay' });
  }
  if (data.role !== 'super_admin' && data.barangayId === null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['barangayId'], message: 'Barangay is required for this role' });
  }
};

export const userCreateSchema = baseUser
  .extend({ password: passwordSchema })
  // For brgy_admin callers the server injects their own barangayId before validating.
  .superRefine((data, ctx) => roleBarangayRule({ ...data, barangayId: data.barangayId ?? null }, ctx));

export const userUpdateSchema = baseUser
  .partial()
  .extend({
    password: passwordSchema.optional().or(z.literal('').transform(() => undefined)),
    status: z.enum(RECORD_STATUS_VALUES).optional(),
  })
  .superRefine(roleBarangayRule);

export const userListQuery = paginationQuery.extend({
  role: z.enum(ROLE_VALUES).optional(),
  barangayId: uuid.optional(),
  status: z.enum(RECORD_STATUS_VALUES).optional(),
});
