// File: antrerapi-data/test/typeorm-comparison.spec.ts
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource, type Logger } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TypeormServiceItemEntity } from '../src/typeorm-compare/service-item.entity.js';
import { TypeormCatalogService } from '../src/typeorm-compare/typeorm-catalog.service.js';
import { TypeormCompareModule } from '../src/typeorm-compare/typeorm-compare.module.js';
import { createTypeormPostgresOptions } from '../src/typeorm-compare/typeorm-data-source.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
} from './pg-schema-helper.js';

describe('TypeORM 1.1.4 Pembanding di NestJS 12 (MigrationInterface & Repository)', () => {
  const tenantId = '01950400-0000-7000-8000-000000000001';
  let ctx: EphemeralSchemaContext;
  let moduleRef: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;
  let service: TypeormCatalogService;

  beforeAll(async () => {
    ctx = await createEphemeralSchema('m23_nest_to');

    // Jalankan TypeORM MigrationInterface secara eksplisit dengan synchronize: false.
    const migrationDataSource = new DataSource(createTypeormPostgresOptions(ctx.schemaUrl));
    await migrationDataSource.initialize();
    try {
      await migrationDataSource.runMigrations();
    } finally {
      await migrationDataSource.destroy();
    }

    moduleRef = await Test.createTestingModule({
      imports: [TypeormCompareModule.forRoot(ctx.schemaUrl)],
    }).compile();
    await moduleRef.init();

    service = moduleRef.get(TypeormCatalogService);
  });

  afterAll(async () => {
    try {
      await moduleRef?.close();
    } finally {
      await ctx?.cleanup();
    }
  });

  it('MigrationInterface membuat tabel dan mencatat riwayat migration tanpa synchronize', async () => {
    const queries: string[] = [];
    const recorder: Logger = {
      logQuery: (query) => {
        queries.push(query);
      },
      logQueryError: () => {},
      logQuerySlow: () => {},
      logSchemaBuild: () => {},
      logMigration: () => {},
      log: () => {},
    };
    const verifyDs = new DataSource({
      ...createTypeormPostgresOptions(ctx.schemaUrl),
      logger: recorder,
    });
    await verifyDs.initialize();
    try {
      // Connect tidak boleh menjalankan DDL, termasuk CREATE EXTENSION untuk kolom uuid.
      expect(queries.length).toBeGreaterThan(0);
      expect(queries.filter((query) => /^\s*(CREATE|ALTER|DROP)\b/i.test(query))).toEqual([]);

      const hasPending = await verifyDs.showMigrations();
      expect(hasPending).toBe(false);
      expect(verifyDs.options.synchronize).toBe(false);
      // Entity dan migration harus sepakat: synchronize/migration:generate tidak menemukan selisih.
      const diff = await verifyDs.driver.createSchemaBuilder().log();
      expect(diff.upQueries.map((q) => q.query)).toEqual([]);
    } finally {
      await verifyDs.destroy();
    }
  });

  it('Repository.create + save menjaga nilai bigint melalui ValueTransformer', async () => {
    const created = await service.create({
      tenantId,
      code: 'HAIR-SPA',
      name: 'Hair Spa Premium',
      durationMinutes: 60,
      priceIdr: 185000n,
    });

    expect(created.id).toBeTruthy();
    expect(created.priceIdr).toBe(185000n);

    const list = await service.listByTenant(tenantId);
    expect(list.some((item) => item.code === 'HAIR-SPA' && item.priceIdr === 185000n)).toBe(true);
  });

  it('updatePrice memperbarui nominal bigint di PostgreSQL', async () => {
    const updated = await service.updatePrice(tenantId, 'HAIR-SPA', 210000n);
    expect(updated.priceIdr).toBe(210000n);

    // Baca ulang: object hasil save() tidak membuktikan apa yang tersimpan.
    const stored = await service.listByTenant(tenantId);
    expect(stored.map((item) => [item.code, item.priceIdr])).toEqual([['HAIR-SPA', 210000n]]);
  });

  it('listByTenant dan updatePrice tidak melewati batas tenant, presisi bigint utuh', async () => {
    const otherTenantId = '01950400-0000-7000-8000-000000000002';
    await service.create({
      tenantId: otherTenantId,
      code: 'SCALING',
      name: 'Scaling Gigi',
      durationMinutes: 40,
      priceIdr: 9007199254740993n,
    });

    const other = await service.listByTenant(otherTenantId);
    expect(other.map((item) => [item.code, item.priceIdr])).toEqual([['SCALING', 9007199254740993n]]);
    const own = await service.listByTenant(tenantId);
    expect(own.map((item) => item.code)).toEqual(['HAIR-SPA']);
    await expect(service.updatePrice(tenantId, 'SCALING', 1n)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('listByTenant menyembunyikan layanan nonaktif', async () => {
    const inactiveTenantId = '01950400-0000-7000-8000-000000000003';
    await service.create({
      tenantId: inactiveTenantId,
      code: 'LAMA',
      name: 'Layanan Lama',
      durationMinutes: 30,
      priceIdr: 1000n,
    });
    await moduleRef
      .get(DataSource)
      .getRepository(TypeormServiceItemEntity)
      .update({ tenantId: inactiveTenantId }, { isActive: false });

    expect(await service.listByTenant(inactiveTenantId)).toEqual([]);
  });

  it('duplikat kode dalam tenant yang sama memetakan SQLState 23505 ke ConflictException', async () => {
    await expect(
      service.create({
        tenantId,
        code: 'HAIR-SPA',
        name: 'Duplikat Hair Spa',
        durationMinutes: 45,
        priceIdr: 150000n,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
