// File: solusi/latihan-3/test/latihan-3.spec.ts
import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaPgConnection } from '../../shared/prisma-pg-factory.js';
import { createMigratedSchema, type EphemeralSchema } from '../../shared/schema-helper.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { topSpenders, type TopSpendersParams } from '../src/top-spenders.query.js';

describe('Solusi Latihan 3 · $queryRaw aman dengan Prisma.sql dan Prisma.join', () => {
  let schema: EphemeralSchema;
  let prisma: PrismaClient;
  let closePool: () => Promise<void>;
  let tenantA = '';
  let tenantB = '';

  beforeAll(async () => {
    schema = await createMigratedSchema('latihan-3');
    const connection = createPrismaPgConnection(schema.schemaUrl);
    closePool = () => connection.pool.end();
    prisma = new PrismaClient({ adapter: connection.adapter });

    tenantA = (await prisma.tenant.create({ data: { slug: 'a' } })).id;
    tenantB = (await prisma.tenant.create({ data: { slug: 'b' } })).id;
    const visit = (tenantId: string, customerId: string, status: string, amountIdr: bigint) => ({
      tenantId,
      customerId,
      status,
      amountIdr,
      visitedAt: new Date('2026-12-01T03:00:00.000Z'),
    });
    const ayu = await prisma.customer.create({ data: { tenantId: tenantA, name: 'Ayu' } });
    const budi = await prisma.customer.create({ data: { tenantId: tenantA, name: 'Budi' } });
    const zaki = await prisma.customer.create({ data: { tenantId: tenantB, name: 'Zaki' } });
    await prisma.visit.createMany({
      data: [
        visit(tenantA, ayu.id, 'DONE', 9007199254740000n),
        visit(tenantA, ayu.id, 'DONE', 993n),
        visit(tenantA, ayu.id, 'CANCELLED', 500000n),
        visit(tenantA, budi.id, 'DONE', 100000n),
        visit(tenantA, budi.id, 'NO_SHOW', 50000n),
        visit(tenantB, zaki.id, 'DONE', 999999999n),
      ],
    });
  });

  afterAll(async () => {
    try {
      await prisma?.$disconnect();
      await closePool?.();
    } finally {
      await schema?.cleanup();
    }
  });

  const params = (override: Partial<TopSpendersParams> = {}): TopSpendersParams => ({
    tenantId: tenantA,
    statuses: ['DONE'],
    minVisits: 1,
    limit: 10,
    ...override,
  });

  it('menjumlahkan per pelanggan, bigint utuh, dan hanya milik tenant yang diminta', async () => {
    expect(await topSpenders(prisma, params())).toMatchObject([
      { name: 'Ayu', visits: 2, totalIdr: '9007199254740993' },
      { name: 'Budi', visits: 1, totalIdr: '100000' },
    ]);
    expect(await topSpenders(prisma, params({ tenantId: tenantB }))).toMatchObject([
      { name: 'Zaki', totalIdr: '999999999' },
    ]);
  });

  it('daftar status memakai Prisma.join, dan minVisits menyaring lewat HAVING', async () => {
    const all = await topSpenders(prisma, params({ statuses: ['DONE', 'NO_SHOW', 'CANCELLED'] }));
    expect(all.map((row) => [row.name, row.visits])).toEqual([['Ayu', 3], ['Budi', 2]]);
    const frequent = await topSpenders(prisma, params({ minVisits: 2 }));
    expect(frequent.map((row) => row.name)).toEqual(['Ayu']);
  });

  it('status kosong menghasilkan daftar kosong, bukan error', async () => {
    expect(await topSpenders(prisma, params({ statuses: [] }))).toEqual([]);
  });

  it('input yang berbahaya atau tidak sah ditolak sebelum menyentuh database', async () => {
    const attempts: Array<Partial<TopSpendersParams>> = [
      { tenantId: "x' OR '1'='1" },
      { tenantId: 'bukan-uuid' },
      { statuses: ["DONE') OR ('1'='1" as never] },
      { statuses: ['done' as never] },
      { statuses: ['DONE', 'DONE', 'DONE', 'DONE'] },
      { minVisits: 0 },
      { minVisits: 1.5 },
      { limit: 101 },
      { limit: Number.NaN },
    ];
    for (const attempt of attempts) {
      await expect(topSpenders(prisma, params(attempt))).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
