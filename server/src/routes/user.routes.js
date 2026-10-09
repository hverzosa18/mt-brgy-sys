import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/user.controller.js';
import { audit } from '../middlewares/audit.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { validate } from '../middlewares/validate.js';
import { idParam, userListQuery } from '../validators/index.js';

const router = Router();

// super_admin: all users · brgy_admin: own barangay's staff accounts (enforced by tenantScope)
router.use(authenticate, tenantScope, authorize(ROLES.SUPER_ADMIN, ROLES.BRGY_ADMIN));

router.get('/', validate({ query: userListQuery }), ctrl.list);
router.get('/:id', validate({ params: idParam }), ctrl.get);
router.post('/', audit({ module: 'user', action: 'create' }), ctrl.create); // validated in controller after tenant injection
router.patch('/:id', validate({ params: idParam }), audit({ module: 'user', action: 'update' }), ctrl.update);
router.post('/:id/unlock', validate({ params: idParam }), audit({ module: 'user', action: 'update' }), ctrl.unlock);
router.delete('/:id', validate({ params: idParam }), audit({ module: 'user', action: 'delete' }), ctrl.remove);

export default router;
