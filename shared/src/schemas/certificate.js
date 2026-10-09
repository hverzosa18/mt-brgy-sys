import { z } from 'zod';
import { CERTIFICATE_TYPES } from '../constants.js';
import { optionalText, paginationQuery, requiredText, uuid } from './common.js';

export const certificateIssueSchema = z.object({
  residentId: uuid,
  type: z.enum(CERTIFICATE_TYPES, { errorMap: () => ({ message: 'Choose a certificate type' }) }),
  purpose: requiredText('Purpose', 200),
  orNumber: optionalText(40),
  /** Fee collected in pesos; empty means free of charge. */
  amount: z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.coerce.number().min(0, 'Must be 0 or more').max(100_000).nullable()
  ),
});

export const certificateListQuery = paginationQuery.extend({
  type: z.enum(CERTIFICATE_TYPES).optional(),
  residentId: uuid.optional(),
});
