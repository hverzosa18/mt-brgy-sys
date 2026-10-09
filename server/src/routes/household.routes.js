import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/household.controller.js';
import { audit } from '../middlewares/audit.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { validate } from '../middlewares/validate.js';
import { householdListQuery, householdMemberParams, idParam } from '../validators/index.js';

const router = Router();

// Read: every role (own barangay; super admins see all). Write: barangay admins and staff.
router.use(authenticate, tenantScope);
const canWrite = authorize(ROLES.BRGY_ADMIN, ROLES.BRGY_STAFF);
const byId = validate({ params: idParam });
const byMember = validate({ params: householdMemberParams });
const auditHousehold = (action) => audit({ module: 'household', action });

router.get('/', validate({ query: householdListQuery }), ctrl.list);
router.get('/puroks', ctrl.puroks);
router.get('/next-number', canWrite, ctrl.nextNumber);
router.get('/:id', byId, ctrl.get);
router.post('/', canWrite, auditHousehold('create'), ctrl.create);
router.patch('/:id', canWrite, byId, auditHousehold('update'), ctrl.update);
router.delete('/:id', canWrite, byId, auditHousehold('delete'), ctrl.remove);

// Member linking (spec Phase 4: "member linking via residents.household_id")
router.post('/:id/members', canWrite, byId, auditHousehold('update'), ctrl.addMember);
router.patch('/:id/members/:residentId', canWrite, byMember, auditHousehold('update'), ctrl.updateMember);
router.delete('/:id/members/:residentId', canWrite, byMember, auditHousehold('update'), ctrl.removeMember);
router.post('/:id/head', canWrite, byId, auditHousehold('update'), ctrl.setHead);

export default router;
