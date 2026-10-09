import { z } from 'zod';
import { DWELLING_TYPES, ELECTRICITY_SOURCES, INCOME_BRACKETS, RELATIONSHIPS_TO_HEAD, WATER_SOURCES } from '../constants.js';
import { optionalText, paginationQuery, requiredText, uuid } from './common.js';

const optionalEnum = (values) =>
  z
    .union([z.enum(values), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const householdFields = {
  householdNo: requiredText('Household no.', 30).regex(/^[\w-]+$/, 'Use letters, numbers and dashes only'),
  purok: optionalText(60),
  street: optionalText(120),
  landmark: optionalText(150),
  dwellingType: optionalEnum(DWELLING_TYPES),
  waterSource: optionalEnum(WATER_SOURCES),
  electricitySource: optionalEnum(ELECTRICITY_SOURCES),
  monthlyIncomeRange: optionalEnum(INCOME_BRACKETS),
};

/** Optionally pick the head at creation time; they are added as a member automatically. */
export const householdCreateSchema = z.object({
  ...householdFields,
  headId: z
    .union([uuid, z.literal(''), z.null()])
    .optional()
    .transform((v) => v || null),
});

export const householdUpdateSchema = z.object(householdFields).partial();

export const householdListQuery = paginationQuery.extend({
  purok: z.string().trim().optional(),
  hasHead: z.enum(['true', 'false']).optional(),
  sort: z.enum(['number', 'newest', 'members']).default('number'),
});

export const householdMemberSchema = z.object({
  residentId: uuid,
  relationshipToHead: optionalEnum(RELATIONSHIPS_TO_HEAD),
  /** Required to take a resident out of another household. */
  move: z.boolean().optional().default(false),
});

export const householdMemberUpdateSchema = z.object({
  relationshipToHead: optionalEnum(RELATIONSHIPS_TO_HEAD),
});

export const householdHeadSchema = z.object({ residentId: uuid });

export const householdMemberParams = z.object({ id: uuid, residentId: uuid });
