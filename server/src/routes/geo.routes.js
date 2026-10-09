import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import * as ctrl from '../controllers/geo.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import { validate } from '../middlewares/validate.js';
import {
  barangayCreateSchema,
  barangayListQuery,
  barangayUpdateSchema,
  cityCreateSchema,
  cityListQuery,
  cityUpdateSchema,
  idParam,
  provinceCreateSchema,
  provinceListQuery,
  provinceUpdateSchema,
} from '../validators/index.js';

const superAdmin = authorize(ROLES.SUPER_ADMIN);
const byId = validate({ params: idParam });

// ─── /api/provinces ─────────────────────────────────────────────────────
export const provinceRouter = Router();
provinceRouter.use(authenticate);
provinceRouter.get('/', validate({ query: provinceListQuery }), ctrl.listProvinces);
provinceRouter.get('/regions', ctrl.listRegions);
provinceRouter.get('/:id', byId, ctrl.getProvince);
provinceRouter.post('/', superAdmin, validate({ body: provinceCreateSchema }), ctrl.createProvince);
provinceRouter.patch('/:id', superAdmin, byId, validate({ body: provinceUpdateSchema }), ctrl.updateProvince);
provinceRouter.delete('/:id', superAdmin, byId, ctrl.deleteProvince);

// ─── /api/cities ────────────────────────────────────────────────────────
export const cityRouter = Router();
cityRouter.use(authenticate);
cityRouter.get('/', validate({ query: cityListQuery }), ctrl.listCities);
cityRouter.get('/:id', byId, ctrl.getCity);
cityRouter.post('/', superAdmin, validate({ body: cityCreateSchema }), ctrl.createCity);
cityRouter.patch('/:id', superAdmin, byId, validate({ body: cityUpdateSchema }), ctrl.updateCity);
cityRouter.delete('/:id', superAdmin, byId, ctrl.deleteCity);

// ─── /api/barangays (tenant-scoped) ─────────────────────────────────────
export const barangayRouter = Router();
barangayRouter.use(authenticate, tenantScope);
barangayRouter.get('/', validate({ query: barangayListQuery }), ctrl.listBarangays);
barangayRouter.get('/:id', byId, ctrl.getBarangay);
barangayRouter.post('/', superAdmin, validate({ body: barangayCreateSchema }), ctrl.createBarangay);
barangayRouter.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.BRGY_ADMIN),
  byId,
  validate({ body: barangayUpdateSchema }),
  ctrl.updateBarangay
);
barangayRouter.delete('/:id', superAdmin, byId, ctrl.deleteBarangay);
