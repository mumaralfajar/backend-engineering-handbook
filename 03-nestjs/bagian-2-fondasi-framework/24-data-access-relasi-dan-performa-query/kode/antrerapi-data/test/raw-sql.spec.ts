// File: antrerapi-data/test/raw-sql.spec.ts
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { searchCustomers } from '../src/customer/customer-search.query.js';
import { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { recordQueries } from './query-recorder.js';
import { startTestApp, type TestApp } from './test-app.js';

// Payload klasik: menutup string lalu membuat syarat yang selalu benar.
const PAYLOAD = "' OR '1'='1";

describe('$queryRaw, Prisma.sql, TypedSQL, dan SQL injection', () => {
  let t: TestApp;
  let salonId: string;

  beforeAll(async () => {
    t = await startTestApp('m24_nest_raw');
    salonId = (await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'salon-melati' } })).id;
  });

  afterAll(async () => {
    await t?.close();
  });

  const get = (url: string) => request(t.app.getHttpServer()).get(url);

  it('$queryRawUnsafe dengan string yang digabung membocorkan pelanggan semua tenant', async () => {
    const leaked = await t.prisma.$queryRawUnsafe<unknown[]>(
      `SELECT id FROM customers WHERE tenant_id = '${salonId}' AND name = '${PAYLOAD}'`,
    );
    expect(leaked).toHaveLength(4);

    const safe = await t.prisma.$queryRaw<unknown[]>`
      SELECT id FROM customers WHERE tenant_id = ${salonId}::uuid AND name = ${PAYLOAD}`;
    expect(safe).toEqual([]);

    // $queryRawUnsafe dengan placeholder dan argumen terpisah juga aman.
    const parameterized = await t.prisma.$queryRawUnsafe<unknown[]>(
      'SELECT id FROM customers WHERE tenant_id = $1::uuid AND name = $2',
      salonId,
      PAYLOAD,
    );
    expect(parameterized).toEqual([]);
  });

  it('tagged template mengirim nilai sebagai parameter, bukan bagian teks SQL', async () => {
    const queries = await recordQueries(t.prisma, () =>
      t.prisma.$queryRaw`SELECT id FROM customers WHERE name = ${PAYLOAD}`,
    );
    expect(queries[0]?.sql).toBe('SELECT id FROM customers WHERE name = $1');
    expect(queries[0]?.params).toEqual([PAYLOAD]);
  });

  it('tanpa parameter, $queryRawUnsafe menjalankan statement kedua walau akhirnya error', async () => {
    await t.prisma.$executeRaw`CREATE TABLE victim (n int)`;
    await t.prisma.$executeRaw`INSERT INTO victim VALUES (1)`;
    const input = "x'; DELETE FROM victim; --";
    await expect(
      t.prisma.$queryRawUnsafe(`SELECT n FROM victim WHERE n::text = '${input}'`),
    ).rejects.toThrow();
    const rows = await t.prisma.$queryRaw<Array<{ total: number }>>`
      SELECT count(*)::int AS total FROM victim`;
    expect(rows[0]?.total).toBe(0);
  });

  it('nama kolom yang dikirim sebagai parameter tidak mengurutkan apa pun', async () => {
    const queries = await recordQueries(t.prisma, () =>
      t.prisma.$queryRaw`SELECT name FROM customers ORDER BY ${'name'} DESC`,
    );
    expect(queries[0]?.sql).toBe('SELECT name FROM customers ORDER BY $1 DESC');
  });

  it('tipe hasil: count menjadi bigint, int tetap number, timestamptz menjadi Date', async () => {
    const [row] = await t.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT count(*) AS total, count(*)::int AS total_int, sum(price_idr) AS revenue,
             max(starts_at) AS latest
      FROM bookings WHERE tenant_id = ${salonId}::uuid`;
    expect(row?.['total']).toBe(6n);
    expect(row?.['total_int']).toBe(6);
    // sum(bigint) bertipe numeric di PostgreSQL, jadi Prisma memberi Decimal.
    expect(row?.['revenue']).toBeInstanceOf(Prisma.Decimal);
    expect(row?.['latest']).toBeInstanceOf(Date);
    expect(() => JSON.stringify(row)).toThrow(/BigInt/);
  });

  it('tipe yang tidak dikenal Prisma harus di-cast, dan Prisma.join menolak array kosong', async () => {
    await expect(t.prisma.$queryRaw`SELECT tstzrange(now(), now()) AS r`).rejects.toThrow(
      /tstzrange/,
    );
    await expect(
      t.prisma.$queryRaw`SELECT tstzrange(now(), now())::text AS r`,
    ).resolves.toHaveLength(1);
    expect(() => Prisma.join([])).toThrow(/empty array/);
  });

  it('searchCustomers memperlakukan wildcard dan payload sebagai teks biasa', async () => {
    const base = { tenantId: salonId, sort: 'name' as const, limit: 20, offset: 0 };
    expect(await searchCustomers(t.prisma, base)).toHaveLength(3);
    expect(await searchCustomers(t.prisma, { ...base, search: 'din' })).toHaveLength(1);
    for (const search of ['%', '_', '\\', PAYLOAD]) {
      expect(await searchCustomers(t.prisma, { ...base, search })).toEqual([]);
    }
  });

  it('GET customers hanya menghitung booking COMPLETED milik tenant di path', async () => {
    const res = await get('/api/v1/tenants/salon-melati/customers?sort=visits').expect(200);
    expect(res.body).toMatchObject({ total: 3 });
    expect(
      (res.body as { data: Array<{ name: string; visitCount: number }> }).data.map(
        (row) => [row.name, row.visitCount],
      ),
    ).toEqual([
      ['Eko Contoh', 2],
      ['Dina Contoh', 0],
      ['Fitri Contoh', 0],
    ]);
    expect(res.text).not.toContain('+62');

    const other = await get('/api/v1/tenants/klinik-sehat/customers').expect(200);
    expect(other.body).toMatchObject({ total: 1, data: [{ name: 'Hadi Contoh' }] });
  });

  it('GET customers menolak sort dan q yang tidak sah dengan 400', async () => {
    for (const query of [
      'sort=phone',
      'sort=name%3BDROP%20TABLE%20customers',
      'q=',
      'q=%00',
      `q=${'a'.repeat(81)}`,
      'q=a&q=b',
      'size=0',
    ]) {
      await get(`/api/v1/tenants/salon-melati/customers?${query}`).expect(400);
    }
  });

  it('laporan TypedSQL mengelompokkan per hari lokal dan tidak mencampur tenant', async () => {
    const res = await get(
      '/api/v1/tenants/salon-melati/reports/daily?from=2026-12-09&to=2026-12-10',
    ).expect(200);
    const rows = res.body as Array<Record<string, unknown>>;
    expect(
      rows.map((row) => [row['day'], row['staffName'], row['totalBookings'], row['revenueIdr']]),
    ).toEqual([
      // SM-0004 berstatus CANCELLED dan SM-0003 masih PENDING_PAYMENT: tidak dihitung.
      ['2026-12-09', 'Ayu Lestari', 1, '75000'],
      ['2026-12-09', 'Citra Handayani', 1, '120000'],
      ['2026-12-10', 'Ayu Lestari', 1, '75000'],
      ['2026-12-10', 'Bima Saputra', 1, '75000'],
    ]);

    const other = await get(
      '/api/v1/tenants/klinik-sehat/reports/daily?from=2026-12-09&to=2026-12-10',
    ).expect(200);
    expect(other.body).toMatchObject([{ staffName: 'Gita Maharani', revenueIdr: '350000' }]);
  });

  it('laporan menolak tanggal dan rentang tidak sah dengan 400', async () => {
    for (const query of [
      '',
      'from=2026-12-01',
      'from=2026-12-02&to=2026-12-01',
      'from=2026-01-01&to=2026-04-03',
      'from=2026-02-30&to=2026-03-01',
      'from=abc&to=def',
      'from=2026-12-01&to=2026-12-02&tenantId=x',
    ]) {
      await get(`/api/v1/tenants/salon-melati/reports/daily?${query}`).expect(400);
    }
    // 92 hari persis masih diterima.
    await get('/api/v1/tenants/salon-melati/reports/daily?from=2026-01-01&to=2026-04-02').expect(200);
  });

  it('raw query butuh search_path: opsi schema adapter saja tidak cukup', async () => {
    const pool = new Pool({ connectionString: t.ctx.schemaUrl });
    const plain = new PrismaClient({
      adapter: new PrismaPg(pool, { schema: t.ctx.schemaName }),
    });
    try {
      // Query model bekerja karena adapter menulis nama schema di SQL.
      await expect(plain.tenant.count()).resolves.toBe(2);
      await expect(plain.$queryRaw`SELECT count(*) FROM tenants`).rejects.toThrow(
        /does not exist/,
      );
    } finally {
      await plain.$disconnect();
      await pool.end();
    }
  });

  it('sesi bukan UTC menggeser waktu, dan factory mengunci TimeZone=UTC', async () => {
    const setting = await t.prisma.$queryRaw<Array<{ setting: string; source: string }>>`
      SELECT setting, source FROM pg_settings WHERE name = 'TimeZone'`;
    // source "client" berarti dipasang oleh koneksi kita, bukan kebetulan bawaan server.
    expect(setting[0]).toEqual({ setting: 'UTC', source: 'client' });

    const pool = new Pool({
      connectionString: t.ctx.schemaUrl,
      options: `-c TimeZone=Asia/Jakarta -c search_path=${t.ctx.schemaName}`,
    });
    const jakarta = new PrismaClient({
      adapter: new PrismaPg(pool, { schema: t.ctx.schemaName }),
    });
    try {
      const where = { code: 'SM-0001' };
      const correct = await t.prisma.booking.findFirstOrThrow({ where });
      const shifted = await jakarta.booking.findFirstOrThrow({ where });
      expect(correct.startsAt.toISOString()).toBe('2026-12-10T02:00:00.000Z');
      expect(shifted.startsAt.toISOString()).toBe('2026-12-10T09:00:00.000Z');
      await expect(
        jakarta.booking.count({ where: { ...where, startsAt: correct.startsAt } }),
      ).resolves.toBe(0);
    } finally {
      await jakarta.$disconnect();
      await pool.end();
    }
  });
});
