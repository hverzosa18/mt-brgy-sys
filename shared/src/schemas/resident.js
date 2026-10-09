import { z } from 'zod';
import {
  BLOOD_TYPES,
  CIVIL_STATUSES,
  EDUCATION_LEVELS,
  EMPLOYMENT_STATUSES,
  INCOME_BRACKETS,
  MANUAL_SECTORS,
  RELATIONSHIPS_TO_HEAD,
  RESIDENT_STATUSES,
  SECTORS,
  SEX_OPTIONS,
} from '../constants.js';
import { optionalText, paginationQuery, requiredText, uuid } from './common.js';

/** Empty select values ("") become null. */
const optionalEnum = (values) =>
  z
    .union([z.enum(values), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const todayISO = () => new Date().toISOString().slice(0, 10);

export const isoDate = z
  .string({ required_error: 'Birth date is required' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Invalid date')
  .refine((s) => s >= '1900-01-01', 'Date is too far in the past')
  .refine((s) => s <= todayISO(), 'Date cannot be in the future');

/** Whole years between a YYYY-MM-DD birth date and today (or `on`). */
export function ageFrom(birthDate, on = new Date()) {
  const s = typeof birthDate === 'string' ? birthDate.slice(0, 10) : birthDate.toISOString().slice(0, 10);
  const [y, m, d] = s.split('-').map(Number);
  let age = on.getFullYear() - y;
  if (on.getMonth() + 1 < m || (on.getMonth() + 1 === m && on.getDate() < d)) age -= 1;
  return age;
}

// Socio-economic profile kept in the JSONB `profile` column (spec §5.5).
export const residentProfileSchema = z
  .object({
    religion: optionalText(100),
    nationality: optionalText(100),
    bloodType: optionalEnum(BLOOD_TYPES),
    incomeBracket: optionalEnum(INCOME_BRACKETS),
    employmentStatus: optionalEnum(EMPLOYMENT_STATUSES),
    isRegisteredVoter: z.boolean().nullish().transform((v) => v ?? null),
    precinctNo: optionalText(30),
  })
  .partial();

const residentFields = {
  firstName: requiredText('First name', 100),
  middleName: optionalText(100),
  lastName: requiredText('Last name', 100),
  suffix: optionalText(20),
  sex: z.enum(SEX_OPTIONS, { errorMap: () => ({ message: 'Sex is required' }) }),
  birthDate: isoDate,
  birthPlace: optionalText(150),
  civilStatus: optionalEnum(CIVIL_STATUSES),
  contact: optionalText(50),
  email: z
    .union([z.string().trim().toLowerCase().email('Enter a valid email'), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  occupation: optionalText(100),
  education: optionalEnum(EDUCATION_LEVELS),
  relationshipToHead: optionalEnum(RELATIONSHIPS_TO_HEAD),
  address: optionalText(255),
  status: z.enum(RESIDENT_STATUSES).default('active'),
  profile: residentProfileSchema.default({}),
  /** Only manually-assigned sectors; `senior` is computed from the birth date. */
  sectors: z
    .array(z.enum(SECTORS))
    .default([])
    .transform((list) => [...new Set(list.filter((s) => MANUAL_SECTORS.includes(s)))]),
};

export const residentCreateSchema = z.object(residentFields);

export const residentUpdateSchema = z
  .object(residentFields)
  .partial()
  .extend({ status: z.enum(RESIDENT_STATUSES).optional(), profile: residentProfileSchema.optional(), sectors: residentFields.sectors.optional() });

const csv = (values) =>
  z
    .string()
    .trim()
    .transform((s) => s.split(',').map((v) => v.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).min(1));

export const residentListQuery = paginationQuery.extend({
  sector: csv(SECTORS).optional(),
  status: z.enum([...RESIDENT_STATUSES, 'all']).optional(),
  sex: z.enum(SEX_OPTIONS).optional(),
  ageMin: z.coerce.number().int().min(0).max(130).optional(),
  ageMax: z.coerce.number().int().min(0).max(130).optional(),
  householdId: uuid.optional(),
  /** true → only residents not linked to any household. */
  unassigned: z.enum(['true', 'false']).optional(),
  barangayId: uuid.optional(),
  sort: z.enum(['name', 'newest', 'age']).default('name'),
});
