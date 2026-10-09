import { ROLES } from '../config/constants.js';
import { forbidden } from '../utils/httpError.js';

/**
 * Tenant guard (spec §6.2). Every non-super-admin request is pinned to the user's
 * barangay. Controllers never read the barangay from the request body/query for
 * scoping — they use req.tenant, which is set only here.
 */
export function tenantScope(req, _res, next) {
  const isSuperAdmin = req.user.role === ROLES.SUPER_ADMIN;
  if (!isSuperAdmin && !req.user.barangayId) throw forbidden('No barangay assigned');

  req.tenant = Object.freeze({
    isSuperAdmin,
    barangayId: isSuperAdmin ? null : req.user.barangayId,
    /** Prisma `where` fragment for tenant tables. Empty for super admins. */
    where: (field = 'barangayId') => (isSuperAdmin ? {} : { [field]: req.user.barangayId }),
  });
  next();
}
