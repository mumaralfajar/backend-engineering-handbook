// File: antrerapi-data/test/explain.spec.ts
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encodeBookingCursor } from '../src/booking/booking-cursor.js';
import { createPrismaPgConnection } from '../src/prisma/prisma-pg-factory.js';
import { seedBulk } from '../src/prisma/seed-bulk.js';
import { explain, type PlanSummary } from './explain.js';
import { recordQueries, type RecordedQuery } from './query-recorder.js';
import { startTestApp, type TestApp } from './test-app.js';

const DEPTH = 40_000;
const LIST_INDEX = 'bookings_tenant_id_starts_at_id_idx';
const STAFF_INDEX = 'bookings_tenant_id_staff_id_starts_at_idx';

describe('EXPLAIN (ANALYZE, BUFFERS) atas 100.000 booking', () => {
  let t: TestApp;
  let pool: Pool;
  let tenantId: string;
  /** Baris ke-40.000 dari yang terbaru: posisi "halaman dalam". */
  let deep: { id: string; startsAt: Date };

  beforeAll(async () => {
    t = await startTestApp('m24_nest_plan');
    pool = createPrismaPgConnection(t.ctx.schemaUrl).pool;
    // Bila Anda sudah menambah index ini sebagai migration, buang di schema test
    // agar kondisi "sebelum index" tetap bisa diukur.
    await pool.query('DROP INDEX IF EXISTS bookings_tenant_id_customer_id_starts_at_idx');
    await seedBulk(pool, 50_000);
    tenantId = (await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'studio-beban-a' } })).id;
    deep = await t.prisma.booking.findFirstOrThrow({
      where: { tenantId },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      skip: DEPTH,
      select: { id: true, startsAt: true },
    });
  });

  afterAll(async () => {
    await pool?.end();
    await t?.close();
  });

  /** EXPLAIN atas query bookings terakhir yang dikirim oleh work. */
  async function planOf(work: () => Promise<unknown>): Promise<PlanSummary> {
    const queries = await recordQueries(t.prisma, work);
    const query = queries.findLast((q: RecordedQuery) => /FROM "[^"]+"\."bookings"/.test(q.sql));
    if (!query) {
      throw new Error('Tidak ada query ke bookings yang terekam.');
    }
    return explain(pool, query.sql, query.params);
  }

  const orderBy = [{ startsAt: 'desc' as const }, { id: 'desc' as const }];

  it('offset dalam membaca semua baris yang dilewati', async () => {
    const page = (skip: number) =>
      planOf(() => t.prisma.booking.findMany({ where: { tenantId }, orderBy, skip, take: 20 }));
    const shallow = await page(0);
    const far = await page(DEPTH);
    expect(shallow.indexNames).toContain(LIST_INDEX);
    expect(shallow.buffers).toBeLessThan(40);
    expect(far.buffers).toBeGreaterThan(shallow.buffers * 20);
  });

  it('keyset yang dipakai endpoint tetap murah di halaman dalam', async () => {
    const cursor = encodeBookingCursor(deep);
    const plan = await planOf(() =>
      request(t.app.getHttpServer())
        .get(`/api/v1/tenants/studio-beban-a/bookings?limit=20&cursor=${cursor}`)
        .expect(200),
    );
    expect(plan.indexNames).toContain(LIST_INDEX);
    expect(plan.rowsRemoved).toBeLessThan(50);
    expect(plan.buffers).toBeLessThan(40);
  });

  it('keyset yang hanya memakai OR membaca semua baris sebelum cursor', async () => {
    const plan = await planOf(() =>
      t.prisma.booking.findMany({
        where: {
          tenantId,
          OR: [
            { startsAt: { lt: deep.startsAt } },
            { startsAt: deep.startsAt, id: { lt: deep.id } },
          ],
        },
        orderBy,
        take: 20,
      }),
    );
    expect(plan.rowsRemoved).toBeGreaterThanOrEqual(DEPTH);
  });

  it('cursor bawaan Prisma juga menyaring semua baris sebelum cursor', async () => {
    const plan = await planOf(() =>
      t.prisma.booking.findMany({
        where: { tenantId },
        orderBy,
        cursor: { id: deep.id },
        skip: 1,
        take: 20,
      }),
    );
    expect(plan.rowsRemoved).toBeGreaterThanOrEqual(DEPTH);
  });

  it('perbandingan row value di raw SQL menjadi batas index tanpa Filter', async () => {
    const plan = await explain(
      pool,
      `SELECT id FROM bookings WHERE tenant_id = $1::uuid AND (starts_at, id) < ($2, $3::uuid)
       ORDER BY starts_at DESC, id DESC LIMIT 20`,
      [tenantId, deep.startsAt, deep.id],
    );
    expect(plan.indexNames).toContain(LIST_INDEX);
    expect(plan.rowsRemoved).toBe(0);
    expect(plan.buffers).toBeLessThan(40);
  });

  it('availability hanya menyentuh booking di sekitar hari yang diminta', async () => {
    const queries = await recordQueries(t.prisma, () =>
      request(t.app.getHttpServer())
        .get('/api/v1/tenants/studio-beban-a/availability?serviceCode=SESI-45&date=2026-12-10')
        .expect(200),
    );
    const query = queries.findLast((q) => /FROM "[^"]+"\."bookings"/.test(q.sql));
    expect(query).toBeDefined();
    const bounded = await explain(pool, query!.sql, query!.params);
    expect([STAFF_INDEX, LIST_INDEX]).toEqual(expect.arrayContaining(bounded.indexNames));
    // 20 staf x sekitar satu hari booking, bukan seluruh riwayat.
    expect(bounded.rowsRemoved).toBeLessThan(500);
    expect(bounded.buffers).toBeLessThan(100);

    // SQL yang sama persis, hanya batas bawah starts_at (awal hari WIB - 10 jam) dimundurkan.
    const lowerBound = query!.params.findIndex((p) => String(p).startsWith('2026-12-09T07:00'));
    expect(lowerBound).toBeGreaterThanOrEqual(0);
    const naive = await explain(
      pool,
      query!.sql,
      query!.params.with(lowerBound, '2000-01-01T00:00:00.000Z'),
    );
    expect(naive.rowsRemoved).toBeGreaterThan(20_000);
    expect(naive.buffers).toBeGreaterThan(bounded.buffers * 20);
  });

  it('foreign key customer dan service belum punya index pendukung', async () => {
    const unindexed = await pool.query<{ conname: string }>(
      `SELECT c.conname FROM pg_constraint c
       WHERE c.contype = 'f' AND c.connamespace = $1::regnamespace
         AND NOT EXISTS (
           SELECT 1 FROM pg_index i
           WHERE i.indrelid = c.conrelid
             AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
         )
       ORDER BY c.conname`,
      [t.ctx.schemaName],
    );
    expect(unindexed.rows.map((row) => row.conname)).toEqual([
      'bookings_tenant_id_customer_id_fkey',
      'bookings_tenant_id_service_id_fkey',
    ]);
  });

  it('index (tenant_id, customer_id, starts_at) mengubah riwayat pelanggan', async () => {
    const customer = await t.prisma.customer.findFirstOrThrow({
      where: { tenantId },
      orderBy: { phoneE164: 'asc' },
    });
    const history = () =>
      planOf(() =>
        request(t.app.getHttpServer())
          .get(`/api/v1/tenants/studio-beban-a/bookings?limit=10&customerId=${customer.id}`)
          .expect(200),
      );

    const before = await history();
    expect(before.rowsRemoved).toBeGreaterThan(5000);

    await pool.query(
      'CREATE INDEX bookings_customer_history_idx ON bookings (tenant_id, customer_id, starts_at)',
    );
    await pool.query('ANALYZE bookings');
    const after = await history();
    expect(after.indexNames).toContain('bookings_customer_history_idx');
    expect(after.rowsRemoved).toBe(0);
    expect(after.buffers * 5).toBeLessThan(before.buffers);
  });
});
