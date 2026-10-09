import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/eligibility.controller.js';
import { audit, noBarangay } from '../middlewares/audit.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { singleUpload } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { eligibilityDocParams, eligibilityListQuery, eligibilityTypeParams, idParam } from '../validators/index.js';

// ─── /api/eligibility-types ─────────────────────────────────────────────
// Read: everyone (drives sector filters and forms). Write: super admins (spec §12.6).
export const eligibilityTypeRouter = Router();
const superAdmin = authorize(ROLES.SUPER_ADMIN);
const auditType = (action) => audit({ module: 'eligibility', action, barangayId: noBarangay, recordId: () => null });

eligibilityTypeRouter.use(authenticate);
eligibilityTypeRouter.get('/', ctrl.listTypes);
eligibilityTypeRouter.post('/run-job', superAdmin, ctrl.runJob);
eligibilityTypeRouter.post('/', superAdmin, auditType('create'), ctrl.createType);
eligibilityTypeRouter.patch('/:code', superAdmin, validate({ params: eligibilityTypeParams }), auditType('update'), ctrl.updateType);

// ─── /api/eligibilities ─────────────────────────────────────────────────
// Read: every role in scope. Write: barangay admins and staff.
export const eligibilityRouter = Router();
const canWrite = authorize(ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF);
const byId = validate({ params: idParam });
const byDoc = validate({ params: eligibilityDocParams });
const auditRecord = (action) => audit({ module: 'eligibility', action });

eligibilityRouter.use(authenticate, tenantScope);
eligibilityRouter.get('/', validate({ query: eligibilityListQuery }), ctrl.list);
eligibilityRouter.get('/summary', ctrl.summary);
eligibilityRouter.get('/:id', byId, ctrl.get);
eligibilityRouter.post('/', canWrite, auditRecord('create'), ctrl.create);
eligibilityRouter.patch('/:id', canWrite, byId, auditRecord('update'), ctrl.update);
eligibilityRouter.delete('/:id', canWrite, byId, auditRecord('delete'), ctrl.remove);

eligibilityRouter.get('/:id/documents/:docId', byDoc, ctrl.downloadDocument);
eligibilityRouter.post('/:id/documents', canWrite, byId, auditRecord('update'), singleUpload, ctrl.addDocument);
eligibilityRouter.delete('/:id/documents/:docId', canWrite, byDoc, auditRecord('update'), ctrl.removeDocument);
