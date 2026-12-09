// File: antrerapi-data/src/prisma/seed.ts
import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PrismaClient, TenantPlan } from '../generated/prisma/client.js';
import { createPrismaPgConnection } from './prisma-pg-factory.js';

export async function seedAntreRapi(prisma: PrismaClient): Promise<void> {
  const salon = await prisma.tenant.upsert({
    where: { slug: 'salon-melati' },
    update: { businessName: 'Salon Melati Nusantara', plan: TenantPlan.PRO },
    create: {
      slug: 'salon-melati',
      businessName: 'Salon Melati Nusantara',
      plan: TenantPlan.PRO,
      timezone: 'Asia/Jakarta',
    },
  });

  const klinik = await prisma.tenant.upsert({
    where: { slug: 'klinik-sehat' },
    update: { businessName: 'Klinik Gigi Sehat Bersama', plan: TenantPlan.ENTERPRISE },
    create: {
      slug: 'klinik-sehat',
      businessName: 'Klinik Gigi Sehat Bersama',
      plan: TenantPlan.ENTERPRISE,
      timezone: 'Asia/Jakarta',
    },
  });

  await prisma.outlet.upsert({
    where: { tenantId_code: { tenantId: salon.id, code: 'KMG-01' } },
    update: { name: 'Cabang Kemang', address: 'Jl. Kemang Raya No. 12, Jakarta Selatan' },
    create: {
      tenantId: salon.id,
      code: 'KMG-01',
      name: 'Cabang Kemang',
      address: 'Jl. Kemang Raya No. 12, Jakarta Selatan',
    },
  });

  await prisma.outlet.upsert({
    where: { tenantId_code: { tenantId: klinik.id, code: 'BDG-01' } },
    update: { name: 'Cabang Dago', address: 'Jl. Ir. H. Juanda No. 88, Bandung' },
    create: {
      tenantId: klinik.id,
      code: 'BDG-01',
      name: 'Cabang Dago',
      address: 'Jl. Ir. H. Juanda No. 88, Bandung',
    },
  });

  await prisma.serviceItem.upsert({
    where: { tenantId_code: { tenantId: salon.id, code: 'POTONG-RAMBUT' } },
    update: { name: 'Potong & Cuci Rambut', durationMinutes: 45, bufferMinutes: 10, priceIdr: 75000n },
    create: {
      tenantId: salon.id,
      code: 'POTONG-RAMBUT',
      name: 'Potong & Cuci Rambut',
      durationMinutes: 45,
      bufferMinutes: 10,
      priceIdr: 75000n,
    },
  });

  await prisma.serviceItem.upsert({
    where: { tenantId_code: { tenantId: salon.id, code: 'CREAMBATH' } },
    update: { name: 'Creambath Lidah Buaya', durationMinutes: 60, bufferMinutes: 15, priceIdr: 120000n },
    create: {
      tenantId: salon.id,
      code: 'CREAMBATH',
      name: 'Creambath Lidah Buaya',
      durationMinutes: 60,
      bufferMinutes: 15,
      priceIdr: 120000n,
    },
  });

  await prisma.serviceItem.upsert({
    where: { tenantId_code: { tenantId: klinik.id, code: 'SCALING' } },
    update: { name: 'Scaling & Pembersihan Karang', durationMinutes: 40, bufferMinutes: 15, priceIdr: 350000n },
    create: {
      tenantId: klinik.id,
      code: 'SCALING',
      name: 'Scaling & Pembersihan Karang',
      durationMinutes: 40,
      bufferMinutes: 15,
      priceIdr: 350000n,
    },
  });
}

async function runCli(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL wajib disetel sebelum menjalankan seed.');
  }
  const { pool, adapter } = createPrismaPgConnection(connectionString);
  const prisma = new PrismaClient({ adapter });
  try {
    await prisma.$connect();
    await seedAntreRapi(prisma);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
