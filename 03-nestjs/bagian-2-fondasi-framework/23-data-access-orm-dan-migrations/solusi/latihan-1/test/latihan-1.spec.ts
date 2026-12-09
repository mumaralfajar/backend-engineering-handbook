// File: solusi/latihan-1/test/latihan-1.spec.ts
import { ConflictException } from '@nestjs/common';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PackageService } from '../src/package.service.js';

describe('Solusi Latihan 1 · Prisma schema, CRUD, & P2002', () => {
  const baseUrl =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/belajar';
  const schema = `m23_nest_l1_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  const schemaUrl = url.toString();

  let adminPool: Pool;
  let pgPool: Pool;
  let prisma: PrismaClient;
  let service: PackageService;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: baseUrl });
    await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);

    const solusiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const prismaBin = path.join(solusiRoot, 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(
      process.execPath,
      [prismaBin, 'migrate', 'deploy', '--config', 'latihan-1/prisma.config.ts'],
      { cwd: solusiRoot, env: { ...process.env, DATABASE_URL: schemaUrl }, stdio: 'pipe' },
    );

    pgPool = new Pool({ connectionString: schemaUrl });
    const adapter = new PrismaPg(pgPool, { schema });
    prisma = new PrismaClient({ adapter });
    await prisma.$connect();
    service = new PackageService(prisma);
  });

  afterAll(async () => {
    // beforeAll bisa gagal di tengah jalan; schema tetap harus dibuang.
    try {
      await prisma?.$disconnect();
      await pgPool?.end();
    } finally {
      await adminPool?.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool?.end();
    }
  });

  it('menyimpan paket dengan priceIdr bigint tanpa kehilangan presisi', async () => {
    const pkg = await service.create({
      tenantSlug: 'salon-melati',
      code: 'PAKET-HEMAT',
      name: 'Paket Hemat Potong + Vitamin',
      priceIdr: 135000n,
    });
    expect(pkg.priceIdr).toBe('135000');
  });

  it('mengurutkan daftar paket aktif berdasarkan code menaik', async () => {
    await service.create({
      tenantSlug: 'salon-melati',
      code: 'CREAMBATH-VIP',
      name: 'Creambath VIP',
      priceIdr: 220000n,
    });
    await prisma.bookingPackage.create({
      data: {
        tenantSlug: 'salon-melati',
        code: 'ARSIP-LAMA',
        name: 'Paket yang sudah tidak dijual',
        priceIdr: 10000n,
        isActive: false,
      },
    });
    const list = await service.listByTenant('salon-melati');
    expect(list.map((p) => [p.code, p.priceIdr])).toEqual([
      ['CREAMBATH-VIP', '220000'],
      ['PAKET-HEMAT', '135000'],
    ]);
  });

  it('duplikat kode paket untuk tenant sama memetakan P2002 ke ConflictException', async () => {
    await expect(
      service.create({
        tenantSlug: 'salon-melati',
        code: 'PAKET-HEMAT',
        name: 'Duplikat',
        priceIdr: 50000n,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
