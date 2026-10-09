import { z } from 'zod';
import { CITY_TYPE_VALUES, RECORD_STATUS_VALUES } from '../constants.js';
import { optionalText, paginationQuery, requiredText, uuid } from './common.js';

const psgcCode = z
  .string({ required_error: 'Code is required' })
  .trim()
  .regex(/^\d{9,10}$/, 'PSGC code must be 9–10 digits');

// ---- Province ----
export const provinceCreateSchema = z.object({
  name: requiredText('Name', 150),
  code: psgcCode,
  region: requiredText('Region', 150),
});
export const provinceUpdateSchema = provinceCreateSchema.partial();
export const provinceListQuery = paginationQuery.extend({
  region: z.string().trim().optional(),
});

// ---- City / Municipality ----
export const cityCreateSchema = z.object({
  provinceId: uuid,
  name: requiredText('Name', 150),
  code: psgcCode,
  type: z.enum(CITY_TYPE_VALUES, { required_error: 'Type is required' }),
});
export const cityUpdateSchema = cityCreateSchema.partial();
export const cityListQuery = paginationQuery.extend({
  provinceId: uuid.optional(),
  type: z.enum(CITY_TYPE_VALUES).optional(),
});

// ---- Barangay ----
export const barangayCreateSchema = z.object({
  cityId: uuid,
  name: requiredText('Name', 150),
  code: psgcCode,
  address: optionalText(255),
  contact: optionalText(100),
  /** Printed as the signatory on certificates. */
  punongBarangay: optionalText(150),
  secretary: optionalText(150),
  status: z.enum(RECORD_STATUS_VALUES).default('active'),
});
export const barangayUpdateSchema = barangayCreateSchema.partial().extend({
  status: z.enum(RECORD_STATUS_VALUES).optional(),
});
export const barangayListQuery = paginationQuery.extend({
  provinceId: uuid.optional(),
  cityId: uuid.optional(),
  status: z.enum(RECORD_STATUS_VALUES).optional(),
  hasUsers: z.enum(['true', 'false']).optional(),
});
