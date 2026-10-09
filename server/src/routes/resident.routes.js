import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/resident.controller.js';
import { audit } from '../middlewares/audit.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { singleUpload } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { idParam, residentListQuery } from '../validators/index.js';

const router = Router();

// Read: every role (scoped to own barangay; super admins see all).
// Write: barangay admins and staff only — viewers are read-only (spec §4).
router.use(authenticate, tenantScope);
const canWrite = authorize(ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF);
const byId = validate({ params: idParam });
const auditResident = (action) => audit({ module: 'resident', action });

router.get('/', validate({ query: residentListQuery }), ctrl.list);
router.get('/:id', byId, ctrl.get);
router.post('/', canWrite, auditResident('create'), ctrl.create);
router.patch('/:id', canWrite, byId, auditResident('update'), ctrl.update);
router.delete('/:id', canWrite, byId, auditResident('delete'), ctrl.remove);

for (const kind of ['photo', 'valid-id']) {
  router.get(`/:id/${kind}`, byId, ctrl.downloadFile(kind));
  router.post(`/:id/${kind}`, canWrite, byId, auditResident('update'), singleUpload, ctrl.uploadFile(kind));
  router.delete(`/:id/${kind}`, canWrite, byId, auditResident('update'), ctrl.removeFile(kind));
}

export default router;
