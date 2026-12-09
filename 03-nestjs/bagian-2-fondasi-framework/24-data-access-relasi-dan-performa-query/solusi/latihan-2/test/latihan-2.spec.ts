// File: solusi/latihan-2/test/latihan-2.spec.ts
import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaPgConnection } from '../../shared/prisma-pg-factory.js';
import { createMigratedSchema, type EphemeralSchema } from '../../shared/schema-helper.js';
import { CustomerPageService } from '../src/customer-page.service.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

describe('Solusi Latihan 2 · keyset pagination dengan tie-breaker', () => {
  let schema: EphemeralSchema;
  let prisma: PrismaClient;
  let closePool: () => Promise<void>;
  let service: CustomerPageService;
  let tenantA = '';
  let tenantB = '';

  beforeAll(async () => {
    schema = await createMigratedSchema('latihan-2');
    const connection = createPrismaPgConnection(schema.schemaUrl);
    closePool = () => connection.pool.end();
    prisma = new PrismaClient({ adapter: connection.adapter });
    service = new CustomerPageService(prisma);

    tenantA = (await prisma.tenant.create({ data: { slug: 'a' } })).id;
    tenantB = (await prisma.tenant.create({ data: { slug: 'b' } })).id;
    // 11 pelanggan tenant A dengan hanya 3 nama berbeda, 2 pelanggan milik tenant B.
    const names = ['Ayu', 'Budi', 'Citra'];
    await prisma.customer.createMany({
      data: Array.from({ length: 11 }, (_, n) => ({ tenantId: tenantA, name: names[n % 3] ?? 'Ayu' })),
    });
    await prisma.customer.createMany({
      data: [{ tenantId: tenantB, name: 'Ayu' }, { tenantId: tenantB, name: 'Zaki' }],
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

  it('menelusuri semua halaman tanpa duplikat atau baris terlewat walau nama kembar', async () => {
    const expected = await prisma.customer.findMany({
      where: { tenantId: tenantA },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await service.list(tenantA, 3, cursor);
      seen.push(...page.data.map((row) => row.id));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor);
    expect(pages).toBe(4);
    expect(seen).toEqual(expected.map((row) => row.id));
  });

  it('halaman terakhir yang pas penuh tidak memberi cursor, dan tenant lain tidak ikut', async () => {
    const page = await service.list(tenantB, 2);
    expect(page.data.map((row) => row.name)).toEqual(['Ayu', 'Zaki']);
    expect(page.nextCursor).toBeNull();
  });

  it('cursor yang rusak atau berbahaya dijawab BadRequestException', async () => {
    const encode = (value: string): string => Buffer.from(value).toString('base64url');
    const id = '019b0000-0000-7000-8000-000000000000';
    for (const cursor of [
      '',
      'abc',
      '!!!',
      encode('{}'),
      encode('null'),
      encode(`{"n":"Ayu","i":"bukan-uuid"}`),
      encode(`{"n":"a\\u0000b","i":"${id}"}`),
      encode(`{"n":"${'x'.repeat(81)}","i":"${id}"}`),
      encode(`{"n":"Ayu","i":"${id}","x":1}`),
    ]) {
      await expect(service.list(tenantA, 5, cursor)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('limit di luar 1 sampai 100 atau bukan bilangan bulat ditolak', async () => {
    for (const limit of [0, -1, 101, 1.5, Number.NaN]) {
      await expect(service.list(tenantA, limit)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
