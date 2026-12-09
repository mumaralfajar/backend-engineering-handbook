// File: solusi/latihan-1/test/latihan-1.spec.ts
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaPgConnection } from '../../shared/prisma-pg-factory.js';
import { createMigratedSchema, type EphemeralSchema } from '../../shared/schema-helper.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PackageService } from '../src/package.service.js';

describe('Solusi Latihan 1 · many-to-many explicit dan include/select', () => {
  let schema: EphemeralSchema;
  let prisma: PrismaClient<'query'>;
  let closePool: () => Promise<void>;
  let service: PackageService;
  const queries: string[] = [];
  let tenantA = '';
  let tenantB = '';

  beforeAll(async () => {
    schema = await createMigratedSchema('latihan-1');
    const connection = createPrismaPgConnection(schema.schemaUrl);
    closePool = () => connection.pool.end();
    prisma = new PrismaClient({
      adapter: connection.adapter,
      log: [{ emit: 'event', level: 'query' }],
    });
    prisma.$on('query', (event) => {
      queries.push(event.query);
    });
    service = new PackageService(prisma);

    tenantA = (await prisma.tenant.create({ data: { slug: 'a' } })).id;
    tenantB = (await prisma.tenant.create({ data: { slug: 'b' } })).id;
    for (const [tenantId, code, price] of [
      [tenantA, 'POTONG', 75000n],
      [tenantA, 'CREAMBATH', 120000n],
      [tenantA, 'MANICURE', 9007199254740993n],
      [tenantB, 'SCALING', 350000n],
    ] as const) {
      await prisma.serviceItem.create({ data: { tenantId, code, name: code, priceIdr: price } });
    }
  });

  afterAll(async () => {
    try {
      await prisma?.$disconnect();
      await closePool?.();
    } finally {
      await schema?.cleanup();
    }
  });

  it('create lalu list menjumlahkan harga sebagai bigint tanpa kehilangan presisi', async () => {
    await service.create(tenantA, { code: 'hemat', name: 'Paket Hemat', serviceCodes: ['potong', 'CREAMBATH'] });
    await service.create(tenantA, { code: 'MEWAH', name: 'Paket Mewah', serviceCodes: ['MANICURE', 'POTONG'] });
    expect(await service.list(tenantA)).toEqual([
      { code: 'HEMAT', name: 'Paket Hemat', serviceCodes: ['CREAMBATH', 'POTONG'], totalPriceIdr: '195000' },
      { code: 'MEWAH', name: 'Paket Mewah', serviceCodes: ['MANICURE', 'POTONG'], totalPriceIdr: '9007199254815993' },
    ]);
    expect(await service.list(tenantB)).toEqual([]);
  });

  it('list memakai tiga query untuk 2 maupun 12 paket', async () => {
    const countQueries = async (): Promise<number> => {
      queries.length = 0;
      await service.list(tenantA);
      return queries.length;
    };
    const two = await countQueries();
    for (let n = 0; n < 10; n += 1) {
      await service.create(tenantA, { code: `EXTRA-${n}`, name: `Extra ${n}`, serviceCodes: ['POTONG'] });
    }
    expect(await service.list(tenantA)).toHaveLength(12);
    expect(two).toBe(3);
    expect(await countQueries()).toBe(3);
  });

  it('layanan milik tenant lain ditolak di service dan oleh composite foreign key', async () => {
    await expect(
      service.create(tenantA, { code: 'LINTAS', name: 'Lintas', serviceCodes: ['POTONG', 'SCALING'] }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const foreign = await prisma.serviceItem.findFirstOrThrow({ where: { tenantId: tenantB } });
    await expect(
      prisma.servicePackage.create({
        data: { tenantId: tenantA, code: 'LINTAS-2', name: 'x', items: { create: [{ serviceId: foreign.id }] } },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    // Nested write dibatalkan seluruhnya: paketnya pun tidak tersisa.
    expect(await prisma.servicePackage.count({ where: { code: { startsWith: 'LINTAS' } } })).toBe(0);
  });

  it('kode duplikat menjadi ConflictException, input kosong BadRequestException', async () => {
    await expect(
      service.create(tenantA, { code: 'hemat', name: 'Duplikat', serviceCodes: ['POTONG'] }),
    ).rejects.toBeInstanceOf(ConflictException);
    for (const serviceCodes of [[], Array.from({ length: 21 }, (_, n) => `S-${n}`)]) {
      await expect(
        service.create(tenantA, { code: 'KOSONG', name: 'x', serviceCodes }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    // Tenant B punya kode yang sama: unik per tenant, bukan global.
    await service.create(tenantB, { code: 'HEMAT', name: 'Paket B', serviceCodes: ['SCALING'] });
  });
});
