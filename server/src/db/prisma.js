import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// audit_logs / login_logs ids are BIGINT; let them serialize in JSON responses.
if (!BigInt.prototype.toJSON) {
  // eslint-disable-next-line no-extend-native
  BigInt.prototype.toJSON = function toJSON() {
    return this.toString();
  };
}

const blocked = (model) => () => {
  throw new Error(`${model} is append-only; updates and deletes are not allowed`);
};
const appendOnly = (model) => ({
  update: blocked(model),
  updateMany: blocked(model),
  upsert: blocked(model),
  delete: blocked(model),
  deleteMany: blocked(model),
});

function createClient() {
  const base = new PrismaClient({ log: env.isProd ? ['error'] : ['warn', 'error'] });
  // First line of defence for the append-only log tables; the DB triggers are the second.
  return base.$extends({
    name: 'append-only-logs',
    query: { auditLog: appendOnly('AuditLog'), loginLog: appendOnly('LoginLog') },
  });
}

// Reuse a single client across nodemon reloads in development.
const globalForPrisma = globalThis;
export const prisma = globalForPrisma.__prisma ?? createClient();
if (!env.isProd) globalForPrisma.__prisma = prisma;
