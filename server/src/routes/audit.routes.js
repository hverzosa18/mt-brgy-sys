import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/audit.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { validate } from '../middlewares/validate.js';
import { activityQuery, auditIdParam, auditListQuery, loginLogQuery } from '../validators/index.js';

const router = Router();

// super_admin: every log · brgy_admin: own barangay's logs (tenantScope)
router.use(authenticate, tenantScope, authorize(ROLES.SUPER_ADMIN, ROLES.BRGY_ADMIN));

router.get('/', validate({ query: auditListQuery }), ctrl.list);
router.get('/login', validate({ query: loginLogQuery }), ctrl.login);
router.get('/users', validate({ query: auditListQuery }), ctrl.users);
router.get('/activity', validate({ query: activityQuery }), ctrl.activity);
router.get('/:id', validate({ params: auditIdParam }), ctrl.get);

export default router;
