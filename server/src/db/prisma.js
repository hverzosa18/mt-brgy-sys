import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// Reuse a single client across nodemon reloads in development.
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: env.isProd ? ['error'] : ['warn', 'error'],
  });

if (!env.isProd) globalForPrisma.__prisma = prisma;

// Phase 2 will extend this client with audit hooks (spec §2 "Prisma client extensions").
