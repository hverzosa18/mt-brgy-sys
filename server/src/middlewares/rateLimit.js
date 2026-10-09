import rateLimit from 'express-rate-limit';
import { writeLoginLog } from '../services/audit.service.js';
import { clientMeta } from '../utils/request.js';

/** Per-IP throttle on /auth/login (spec §12.7). Account lockout is handled in auth.service. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Throttled attempts are still login attempts — record them (spec §6.4).
  handler: async (req, res, _next, options) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    await writeLoginLog({ email, status: 'failed', reason: 'rate_limited', ...clientMeta(req) });
    res.status(options.statusCode).json({ message: 'Too many login attempts. Please try again later.' });
  },
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});
