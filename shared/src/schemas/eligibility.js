import { z } from 'zod';
import {
  AUTO_RULE_FIELDS,
  AUTO_RULE_OPERATORS,
  DETAIL_FIELD_TYPES,
  ELIGIBILITY_STATES,
  RENEWAL_WINDOW_DAYS,
} from '../constants.js';
import { optionalText, paginationQuery, requiredText, uuid } from './common.js';

export const typeCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{1,29}$/, 'Use 2–30 lowercase letters, numbers or underscores');

/** YYYY-MM-DD; future dates allowed (expiry). Empty → null. */
const optionalDate = z
  .union([
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
      .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Invalid date')
      .refine((s) => s >= '1900-01-01' && s <= '2200-12-31', 'Date is out of range'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

const datesInOrder = (d, ctx) => {
  if (d.issuedDate && d.expiryDate && d.expiryDate < d.issuedDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expiryDate'], message: 'Expiry must be after the issue date' });
  }
};

/** Free-form here; validated against the type's detailFields on the server. */
const details = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]));

/** Only "revoked" is chosen by people; active/expired follow from the expiry date. */
const requestedStatus = z.enum(['active', 'revoked']);

const recordFields = {
  idNumber: optionalText(50),
  issuedDate: optionalDate,
  expiryDate: optionalDate,
  status: requestedStatus.default('active'),
  details: details.default({}),
};

export const eligibilityCreateSchema = z
  .object({ residentId: uuid, type: typeCode, ...recordFields })
  .superRefine(datesInOrder);

export const eligibilityUpdateSchema = z
  .object(recordFields)
  .partial()
  .extend({ status: requestedStatus.optional(), details: details.optional() })
  .superRefine(datesInOrder);

const codeList = z
  .string()
  .trim()
  .transform((s) => s.split(',').map((v) => v.trim()).filter(Boolean))
  .pipe(z.array(typeCode).min(1));

export const eligibilityListQuery = paginationQuery.extend({
  type: codeList.optional(),
  /** "expiring" = active and due within the renewal window. */
  status: z.enum([...ELIGIBILITY_STATES, 'expiring']).optional(),
  residentId: uuid.optional(),
  barangayId: uuid.optional(),
  missingId: z.enum(['true', 'false']).optional(),
  withinDays: z.coerce.number().int().min(1).max(365).default(RENEWAL_WINDOW_DAYS),
  sort: z.enum(['name', 'expiry', 'newest']).default('name'),
});

export const eligibilityDocParams = z.object({ id: uuid, docId: z.string().uuid('Invalid document id') });

// ─── Eligibility types (super admin) ──────────────────────────────────

export const autoRuleSchema = z
  .object({
    field: z.enum(AUTO_RULE_FIELDS),
    operator: z.enum(AUTO_RULE_OPERATORS),
    value: z.union([z.number(), z.string().trim().min(1).max(50)]),
  })
  .superRefine((r, ctx) => {
    if (r.field === 'age' && (typeof r.value !== 'number' || r.value < 0 || r.value > 130)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: 'Age must be a number from 0 to 130' });
    }
    if (r.field !== 'age' && r.operator !== '=') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['operator'], message: 'Only "=" applies to this field' });
    }
  });

export const detailFieldSchema = z
  .object({
    key: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/, 'Key: letters, numbers, underscore'),
    label: requiredText('Label', 80),
    type: z.enum(DETAIL_FIELD_TYPES),
    options: z
      .array(z.object({ value: z.string().trim().min(1).max(50), label: z.string().trim().min(1).max(80) }))
      .max(30)
      .optional(),
  })
  .superRefine((f, ctx) => {
    if (f.type === 'select' && !f.options?.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['options'], message: 'Add at least one option' });
    }
  });

const typeFields = {
  label: requiredText('Label', 80),
  description: optionalText(300),
  autoRule: autoRuleSchema.nullable().default(null),
  detailFields: z
    .array(detailFieldSchema)
    .max(10)
    .default([])
    .superRefine((list, ctx) => {
      const seen = new Set();
      list.forEach((f, i) => {
        if (seen.has(f.key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'key'], message: 'Duplicate key' });
        seen.add(f.key);
      });
    }),
  validityYears: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(1).max(20).nullable()),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
};

export const eligibilityTypeCreateSchema = z.object({ code: typeCode, ...typeFields });
export const eligibilityTypeUpdateSchema = z.object(typeFields).partial();
export const eligibilityTypeParams = z.object({ code: typeCode });

/** Evaluates an auto rule against { age, sex, civilStatus }. Shared so the UI can preview it. */
export function matchesAutoRule(rule, facts) {
  if (!rule) return false;
  const actual = facts?.[rule.field];
  if (actual === null || actual === undefined) return false;
  switch (rule.operator) {
    case '>=': return actual >= rule.value;
    case '>': return actual > rule.value;
    case '<=': return actual <= rule.value;
    case '<': return actual < rule.value;
    case '=': return String(actual) === String(rule.value);
    default: return false;
  }
}
