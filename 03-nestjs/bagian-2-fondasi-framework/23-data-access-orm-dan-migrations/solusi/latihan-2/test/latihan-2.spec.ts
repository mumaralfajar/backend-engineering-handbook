// File: solusi/latihan-2/test/latihan-2.spec.ts
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedVouchers } from '../src/seed.js';

describe('Solusi Latihan 2 · Prisma Migrate V1/V2 & Seed Idempoten', () => {
  const baseUrl =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/belajar';
  const schema = `m23_nest_l2_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schema);
  const schemaUrl = url.toString();

  let adminPool: Pool;
  let pgPool: Pool;
  let prisma: PrismaClient;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: baseUrl });
    await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);

    const solusiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const prismaBin = path.join(solusiRoot, 'node_modules', 'prisma', 'build', 'index.js');
    execFileSync(
      process.execPath,
      [prismaBin, 'migrate', 'deploy', '--config', 'latihan-2/prisma.config.ts'],
      { cwd: solusiRoot, env: { ...process.env, DATABASE_URL: schemaUrl }, stdio: 'pipe' },
    );

    pgPool = new Pool({ connectionString: schemaUrl });
    prisma = new PrismaClient({ adapter: new PrismaPg(pgPool, { schema }) });
    await prisma.$connect();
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

  it('mencatat dua migration V1 dan V2 di _prisma_migrations', async () => {
    const res = await pgPool.query<{ migration_name: string }>(
      `SELECT migration_name FROM "${schema}"."_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name ASC`,
    );
    expect(res.rows.map((r) => r.migration_name)).toEqual([
      '20261209000201_init_vouchers',
      '20261209000202_add_duration_days',
    ]);
  });

  it('seedVouchers bersifat idempoten saat dipanggil berulang', async () => {
    await seedVouchers(prisma);
    await seedVouchers(prisma);

    expect(await prisma.voucherCode.count()).toBe(2);
    const vip = await prisma.voucherCode.findUniqueOrThrow({ where: { code: 'PRO30K' } });
    expect(vip.durationDays).toBe(60);
    expect(vip.discountIdr).toBe(30000n);
  });

  it('constraint CHECK menolak discount_idr negatif lewat SQL langsung', async () => {
    await expect(
      pgPool.query(
        `INSERT INTO "${schema}"."voucher_codes" (id, code, discount_idr, duration_days) VALUES (gen_random_uuid(), 'SALAH', -100, 10)`,
      ),
    ).rejects.toThrow();
  });
});
