// File: solusi/latihan-4/test/latihan-4.spec.ts
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Pool } from 'pg';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CreateStaffProfiles1765238400101 } from '../src/migrations/1765238400101-CreateStaffProfiles.js';
import { StaffProfileEntity } from '../src/staff-profile.entity.js';
import { StaffService } from '../src/staff.service.js';

describe('Solusi Latihan 4 · TypeORM Entity, MigrationInterface, & Repository', () => {
  const baseUrl =
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/belajar';
  const schema = `m23_nest_l4_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const parsed = new URL(baseUrl);
  parsed.searchParams.delete('schema');

  const options: DataSourceOptions = {
    type: 'postgres',
    url: parsed.toString(),
    schema,
    synchronize: false,
    migrationsRun: false,
    // Tanpa dua opsi ini TypeORM menjalankan CREATE EXTENSION "uuid-ossp" saat connect.
    installExtensions: false,
    uuidExtension: 'pgcrypto',
    entities: [StaffProfileEntity],
    migrations: [CreateStaffProfiles1765238400101],
  };

  let adminPool: Pool;
  let moduleRef: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;
  let service: StaffService;
  const tenantId = '01950500-0000-7000-8000-000000000001';

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: baseUrl });
    await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);

    const ds = new DataSource(options);
    await ds.initialize();
    try {
      await ds.runMigrations();
    } finally {
      await ds.destroy();
    }

    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(options),
        TypeOrmModule.forFeature([StaffProfileEntity]),
      ],
      providers: [StaffService],
    }).compile();
    await moduleRef.init();
    service = moduleRef.get(StaffService);
  });

  afterAll(async () => {
    try {
      await moduleRef?.close();
    } finally {
      await adminPool?.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool?.end();
    }
  });

  it('menjalankan MigrationInterface tanpa synchronize dan menyimpan tarif bigint', async () => {
    const saved = await service.register({
      tenantId,
      code: 'STYLIST-01',
      fullName: 'Rina Kusuma',
      baseRateIdr: 90000n,
    });
    expect(saved.baseRateIdr).toBe(90000n);

    const dataSource = moduleRef.get(DataSource);
    expect(dataSource.options.synchronize).toBe(false);
    expect(await dataSource.showMigrations()).toBe(false);
    // Entity dan migration harus sepakat: tidak ada DDL yang tertinggal.
    const diff = await dataSource.driver.createSchemaBuilder().log();
    expect(diff.upQueries.map((q) => q.query)).toEqual([]);
  });

  it('mengurutkan daftar staf tenant melalui Repository.find', async () => {
    await service.register({
      tenantId,
      code: 'BARBER-01',
      fullName: 'Dimas Pratama',
      baseRateIdr: 65000n,
    });
    // Staf tenant lain tidak boleh ikut; nilai di atas safe integer harus utuh.
    await service.register({
      tenantId: '01950500-0000-7000-8000-000000000002',
      code: 'DOKTER-01',
      fullName: 'Sari Wulandari',
      baseRateIdr: 9007199254740993n,
    });
    const list = await service.listByTenant(tenantId);
    expect(list.map((s) => [s.code, s.baseRateIdr])).toEqual([
      ['BARBER-01', 65000n],
      ['STYLIST-01', 90000n],
    ]);
    const other = await service.listByTenant('01950500-0000-7000-8000-000000000002');
    expect(other.map((s) => [s.code, s.baseRateIdr])).toEqual([['DOKTER-01', 9007199254740993n]]);
  });

  it('duplikat kode staf memetakan SQLState 23505 ke ConflictException', async () => {
    await expect(
      service.register({
        tenantId,
        code: 'STYLIST-01',
        fullName: 'Duplikat Rina',
        baseRateIdr: 50000n,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
