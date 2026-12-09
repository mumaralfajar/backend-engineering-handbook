// File: antrerapi-data/test/prisma-migrations-and-seed.spec.ts
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { createPrismaPgConnection } from '../src/prisma/prisma-pg-factory.js';
import { seedAntreRapi } from '../src/prisma/seed.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
  resolveAppRoot,
  runPrismaMigrateDeploy,
} from './pg-schema-helper.js';

describe('Prisma Migrate & Seeding pada PostgreSQL 19', () => {
  let ctx: EphemeralSchemaContext;
  let prisma: PrismaClient;
  let pool: Pool;

  beforeAll(async () => {
    ctx = await createEphemeralSchema('m23_nest_mig');
    runPrismaMigrateDeploy(resolveAppRoot(), ctx.schemaUrl);
    const conn = createPrismaPgConnection(ctx.schemaUrl);
    pool = conn.pool;
    prisma = new PrismaClient({ adapter: conn.adapter });
    await prisma.$connect();
  });

  afterAll(async () => {
    try {
      await prisma?.$disconnect();
      await pool?.end();
    } finally {
      await ctx?.cleanup();
    }
  });

  it('mencatat dua migration sukses di tabel _prisma_migrations termasuk kolom buffer_minutes', async () => {
    const result = await pool.query<{ migration_name: string }>(
      `SELECT migration_name FROM "${ctx.schemaName}"."_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name ASC`,
    );
    expect(result.rows.map((m) => m.migration_name)).toEqual([
      '20261209000001_init_antrerapi',
      '20261209000002_add_service_buffer_minutes',
    ]);
  });

  it('seedAntreRapi bersifat idempoten saat dijalankan berulang', async () => {
    await seedAntreRapi(prisma);
    await seedAntreRapi(prisma);

    const tenantCount = await prisma.tenant.count();
    const outletCount = await prisma.outlet.count();
    const serviceCount = await prisma.serviceItem.count();

    expect(tenantCount).toBe(2);
    expect(outletCount).toBe(2);
    expect(serviceCount).toBe(3);

    const potong = await prisma.serviceItem.findFirstOrThrow({ where: { code: 'POTONG-RAMBUT' } });
    expect(potong.priceIdr).toBe(75000n);
    expect(potong.bufferMinutes).toBe(10);
  });

  it('database CHECK constraint menolak harga negatif meski lewat raw SQL', async () => {
    const salon = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'salon-melati' } });
    await expect(
      pool.query(
        `INSERT INTO "${ctx.schemaName}"."service_items" (id, tenant_id, code, name, duration_minutes, price_idr, updated_at)
         VALUES (gen_random_uuid(), $1, 'NEGATIF', 'Harga Salah', 30, -5000, NOW())`,
        [salon.id],
      ),
    ).rejects.toThrow();
  });
});
