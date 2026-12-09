// File: antrerapi-data/test/prisma-crud-and-errors.spec.ts
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CatalogService } from '../src/catalog/catalog.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedAntreRapi } from '../src/prisma/seed.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
  resolveAppRoot,
  runPrismaMigrateDeploy,
} from './pg-schema-helper.js';

describe('CatalogService (Prisma 7 CRUD & Error Mapping)', () => {
  let ctx: EphemeralSchemaContext;
  let moduleRef: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;
  let catalog: CatalogService;

  beforeAll(async () => {
    ctx = await createEphemeralSchema('m24_nest_crud');
    runPrismaMigrateDeploy(resolveAppRoot(), ctx.schemaUrl);

    moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot(ctx.schemaUrl)],
    }).compile();
    await moduleRef.init();

    const prisma = moduleRef.get(PrismaService);
    await seedAntreRapi(prisma);
    catalog = moduleRef.get(CatalogService);
  });

  afterAll(async () => {
    try {
      await moduleRef?.close();
    } finally {
      await ctx?.cleanup();
    }
  });

  it('listByTenantSlug mengembalikan layanan terurut berdasarkan code dengan priceIdr string', async () => {
    const { data: items, total } = await catalog.listByTenantSlug('salon-melati', 1, 20);
    expect(total).toBe(2);
    expect(items.map((i) => i.code)).toEqual(['CREAMBATH', 'POTONG-RAMBUT']);
    expect(items[0]?.priceIdr).toBe('120000');
  });

  it('create menyimpan layanan baru dengan normalisasi uppercase code', async () => {
    const created = await catalog.create('salon-melati', {
      code: 'smoothing',
      name: 'Smoothing Rambut',
      durationMinutes: 120,
      bufferMinutes: 15,
      priceIdr: '350000',
    });

    expect(created.code).toBe('SMOOTHING');
    expect(created.priceIdr).toBe('350000');
    expect(created.bufferMinutes).toBe(15);
  });

  it('create duplikat code dalam tenant yang sama memetakan P2002 menjadi ConflictException', async () => {
    await expect(
      catalog.create('salon-melati', {
        code: 'POTONG-RAMBUT',
        name: 'Duplikat',
        durationMinutes: 30,
        bufferMinutes: 0,
        priceIdr: '50000',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('update mengubah sebagian field lalu remove menghapus baris dan memetakan P2025 saat hilang', async () => {
    await catalog.create('klinik-sehat', {
      code: 'KONSULTASI',
      name: 'Konsultasi Gigi',
      durationMinutes: 30,
      bufferMinutes: 0,
      priceIdr: '100000',
    });
    const updated = await catalog.update('klinik-sehat', 'KONSULTASI', {
      priceIdr: '400000',
      bufferMinutes: 20,
    });
    expect(updated.priceIdr).toBe('400000');
    expect(updated.bufferMinutes).toBe(20);

    await catalog.remove('klinik-sehat', 'KONSULTASI');
    await expect(catalog.getByCode('klinik-sehat', 'KONSULTASI')).rejects.toBeInstanceOf(NotFoundException);
    await expect(catalog.remove('klinik-sehat', 'KONSULTASI')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('remove layanan yang sudah punya booking menjadi ConflictException, bukan error 500', async () => {
    await expect(catalog.remove('salon-melati', 'CREAMBATH')).rejects.toBeInstanceOf(ConflictException);
    await expect(catalog.getByCode('salon-melati', 'CREAMBATH')).resolves.toMatchObject({ code: 'CREAMBATH' });
  });

  it('getByCode tenant tidak dikenal memetakan ke NotFoundException', async () => {
    await expect(catalog.getByCode('tenant-fiktif', 'APA')).rejects.toBeInstanceOf(NotFoundException);
  });
});
