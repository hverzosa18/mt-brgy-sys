import { Router } from 'express';
import * as stats from '../controllers/stats.controller.js';
import { prisma } from '../db/prisma.js';
import { authenticate } from '../middlewares/auth.js';
import { tenantScope } from '../middlewares/tenant.js';
import auditRoutes from './audit.routes.js';
import authRoutes from './auth.routes.js';
import { barangayRouter, cityRouter, provinceRouter } from './geo.routes.js';
import householdRoutes from './household.routes.js';
import residentRoutes from './resident.routes.js';
import userRoutes from './user.routes.js';

const router = Router();

router.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/provinces', provinceRouter);
router.use('/cities', cityRouter);
router.use('/barangays', barangayRouter);
router.use('/users', userRoutes);
router.use('/audit-logs', auditRoutes);
router.use('/residents', residentRoutes);
router.use('/households', householdRoutes);
router.get('/stats/summary', authenticate, tenantScope, stats.summary);

export default router;
