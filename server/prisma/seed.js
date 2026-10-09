/**
 * Seed data flow (spec §13):
 *   1. Import PSGC provinces → cities/municipalities → barangays
 *   2. Create the super admin account
 * Steps 3–5 (barangay admins, staff, residents) are done through the app.
 *
 * Idempotent: safe to run on every container start.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const __dirname = dirname(fileURLToPath(import.meta.url));
const CHUNK = 5000;

async function insertInChunks(model, rows) {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { count } = await prisma[model].createMany({ data: rows.slice(i, i + CHUNK), skipDuplicates: true });
    inserted += count;
  }
  return inserted;
}

async function seedPsgc() {
  if (process.env.SEED_PSGC === 'false') {
    console.log('• PSGC import skipped (SEED_PSGC=false)');
    return;
  }

  const psgc = JSON.parse(readFileSync(join(__dirname, 'data', 'psgc.json'), 'utf8'));
  const existing = await prisma.barangay.count();
  if (existing >= psgc.barangays.length) {
    console.log(`• PSGC already imported (${existing} barangays)`);
    return;
  }

  console.log(`• Importing PSGC data — ${psgc.source}`);

  // provinces: [code, name, region]
  const p = await insertInChunks(
    'province',
    psgc.provinces.map(([code, name, region]) => ({ id: randomUUID(), code, name, region }))
  );
  const provinceIds = new Map((await prisma.province.findMany({ select: { id: true, code: true } })).map((r) => [r.code, r.id]));

  // cities: [code, name, provinceCode, type]
  const c = await insertInChunks(
    'city',
    psgc.cities
      .filter(([, , provinceCode]) => provinceIds.has(provinceCode))
      .map(([code, name, provinceCode, type]) => ({ id: randomUUID(), code, name, type, provinceId: provinceIds.get(provinceCode) }))
  );
  const cityIds = new Map((await prisma.city.findMany({ select: { id: true, code: true } })).map((r) => [r.code, r.id]));

  // barangays: [code, name, cityCode]
  const b = await insertInChunks(
    'barangay',
    psgc.barangays
      .filter(([, , cityCode]) => cityIds.has(cityCode))
      .map(([code, name, cityCode]) => ({ id: randomUUID(), code, name, cityId: cityIds.get(cityCode) }))
  );

  console.log(`  ✓ ${p} provinces, ${c} cities/municipalities, ${b} barangays inserted`);
}

async function seedSuperAdmin() {
  const email = (process.env.SEED_SUPERADMIN_EMAIL || 'superadmin@brgy.local').toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD || 'ChangeMe123!';

  const existing = await prisma.user.findFirst({ where: { role: 'super_admin', deletedAt: null } });
  if (existing) {
    console.log(`• Super admin exists (${existing.email})`);
    return;
  }

  await prisma.user.create({
    data: {
      name: 'Super Administrator',
      email,
      password: await bcrypt.hash(password, 12),
      role: 'super_admin',
      barangayId: null,
    },
  });
  console.log(`  ✓ Super admin created: ${email} / ${password}  (change this password after first login)`);
}

async function main() {
  console.log('🌱 Seeding database…');
  await seedPsgc();
  await seedSuperAdmin();
  console.log('🌱 Done.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
