import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/report.controller.js';
import { audit } from '../middlewares/audit.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { validate } from '../middlewares/validate.js';
import { certificateListQuery, idParam } from '../validators/index.js';

// ─── /api/certificates ──────────────────────────────────────────────────
export const certificateRouter = Router();
certificateRouter.use(authenticate, tenantScope);
certificateRouter.get('/', validate({ query: certificateListQuery }), ctrl.listCertificates);
certificateRouter.get('/:id', validate({ params: idParam }), ctrl.getCertificate);
certificateRouter.get('/:id/pdf', validate({ params: idParam }), ctrl.certificatePdf);
certificateRouter.post(
  '/',
  authorize(ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF),
  audit({ module: 'certificate', action: 'create' }),
  ctrl.issueCertificate
);

// ─── /api/exports/:dataset.csv ──────────────────────────────────────────
// Bulk personal data: admins and staff only (viewers can read records but not download them).
// Audit and login logs: super admins and barangay admins.
export const exportRouter = Router();
exportRouter.use(authenticate, tenantScope);
exportRouter.get(
  '/:dataset.csv',
  (req, res, next) =>
    ctrl.isAdminDataset(req.params.dataset)
      ? authorize(ROLES.SUPER_ADMIN, ROLES.BRGY_ADMIN)(req, res, next)
      : authorize(ROLES.SUPER_ADMIN, ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF)(req, res, next),
  ctrl.exportCsv
);
