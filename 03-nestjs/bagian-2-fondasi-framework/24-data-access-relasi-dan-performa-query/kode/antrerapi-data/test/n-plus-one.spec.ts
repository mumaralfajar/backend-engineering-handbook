// File: antrerapi-data/test/n-plus-one.spec.ts
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient as JoinsClient } from '../src/generated/joins/client.js';
import { createPrismaPgConnection } from '../src/prisma/prisma-pg-factory.js';
import { seedBulk } from '../src/prisma/seed-bulk.js';
import { recordQueries, type RecordedQuery } from './query-recorder.js';
import { startTestApp, type TestApp } from './test-app.js';

describe('N+1, include, dataloader, dan relationLoadStrategy', () => {
  let t: TestApp;
  let tenantId: string;

  beforeAll(async () => {
    t = await startTestApp('m24_nest_n1');
    const connection = createPrismaPgConnection(t.ctx.schemaUrl);
    await seedBulk(connection.pool, 200);
    await connection.pool.end();
    tenantId = (await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'studio-beban-a' } })).id;
  });

  afterAll(async () => {
    await t?.close();
  });

  const takeStaff = () =>
    t.prisma.staff.findMany({
      where: { tenantId },
      orderBy: { displayName: 'asc' },
      take: 10,
      select: { id: true },
    });

  it('query di dalam loop menjalankan 1 + N query', async () => {
    const queries = await recordQueries(t.prisma, async () => {
      for (const staff of await takeStaff()) {
        await t.prisma.booking.findMany({ where: { tenantId, staffId: staff.id }, take: 3 });
      }
    });
    expect(queries).toHaveLength(11);
  });

  it('include dan filter in sama-sama 2 query, berapa pun jumlah induknya', async () => {
    const withInclude = await recordQueries(t.prisma, () =>
      t.prisma.staff.findMany({ where: { tenantId }, take: 10, include: { bookings: true } }),
    );
    expect(withInclude).toHaveLength(2);
    expect(withInclude[1]?.sql).toMatch(/"staff_id" IN \(\$/);

    const withIn = await recordQueries(t.prisma, async () => {
      const staff = await takeStaff();
      await t.prisma.booking.findMany({
        where: { tenantId, staffId: { in: staff.map((row) => row.id) } },
      });
    });
    expect(withIn).toHaveLength(2);
  });

  it('include dua tingkat menjalankan satu query per tingkat relasi', async () => {
    const queries = await recordQueries(t.prisma, () =>
      t.prisma.staff.findMany({
        where: { tenantId },
        include: { serviceLinks: { include: { service: true } } },
      }),
    );
    expect(queries).toHaveLength(3);
    expect(queries.every((query) => !query.sql.includes('JOIN'))).toBe(true);
  });

  it('findUnique paralel digabung dataloader, findFirst dan await berurutan tidak', async () => {
    const ids = (await takeStaff()).map((row) => row.id);

    const batched = await recordQueries(t.prisma, () =>
      Promise.all(ids.map((id) => t.prisma.staff.findUnique({ where: { id } }))),
    );
    expect(batched).toHaveLength(1);
    expect(batched[0]?.sql).toMatch(/"id" IN \(\$/);

    const findFirst = await recordQueries(t.prisma, () =>
      Promise.all(ids.map((id) => t.prisma.staff.findFirst({ where: { id } }))),
    );
    expect(findFirst).toHaveLength(10);

    const sequential = await recordQueries(t.prisma, async () => {
      for (const id of ids) {
        await t.prisma.staff.findUnique({ where: { id } });
      }
    });
    expect(sequential).toHaveLength(10);
  });

  it('fluent API di atas findUnique ikut digabung', async () => {
    const ids = (await takeStaff()).map((row) => row.id);
    const queries = await recordQueries(t.prisma, () =>
      Promise.all(ids.map((id) => t.prisma.staff.findUnique({ where: { id } }).serviceLinks())),
    );
    expect(queries).toHaveLength(2);
  });

  it('relationLoadStrategy join (preview relationJoins) menjadi satu query LATERAL', async () => {
    const connection = createPrismaPgConnection(t.ctx.schemaUrl);
    const joins = new JoinsClient({
      adapter: connection.adapter,
      log: [{ emit: 'event', level: 'query' }],
    });
    const queries: RecordedQuery[] = [];
    joins.$on('query', (event) => queries.push({ sql: event.query, params: [] }));
    try {
      const args = {
        where: { tenantId },
        include: { serviceLinks: { include: { service: true } } },
      } as const;

      // Dengan flag aktif, join menjadi strategi bawaan.
      await joins.staff.findMany(args);
      expect(queries).toHaveLength(1);
      expect(queries[0]?.sql).toContain('LEFT JOIN LATERAL');

      queries.length = 0;
      await joins.staff.findMany({ ...args, relationLoadStrategy: 'query' });
      expect(queries).toHaveLength(3);
    } finally {
      await joins.$disconnect();
      await connection.pool.end();
    }
  });

  it('tanpa flag preview, opsi relationLoadStrategy ditolak client', async () => {
    const options = { relationLoadStrategy: 'join', include: { serviceLinks: true } };
    await expect(t.prisma.staff.findMany(options as object)).rejects.toThrow(
      /relationLoadStrategy/,
    );
  });

  it('daftar booking lewat HTTP memakai jumlah query tetap untuk 10 maupun 100 baris', async () => {
    const countFor = async (limit: number): Promise<number> => {
      let rows = 0;
      const queries = await recordQueries(t.prisma, async () => {
        const res = await request(t.app.getHttpServer())
          .get(`/api/v1/tenants/studio-beban-a/bookings?limit=${limit}`)
          .expect(200);
        rows = (res.body as { data: unknown[] }).data.length;
      });
      expect(rows).toBe(limit);
      return queries.length;
    };
    // tenant, booking, staf, layanan, pelanggan.
    expect(await countFor(10)).toBe(5);
    expect(await countFor(100)).toBe(5);
  });

  it('availability memakai jumlah query tetap untuk 1 maupun 20 staf', async () => {
    const countFor = async (url: string, staffCount: number): Promise<number> => {
      const queries = await recordQueries(t.prisma, async () => {
        const res = await request(t.app.getHttpServer()).get(url).expect(200);
        expect((res.body as { staff: unknown[] }).staff).toHaveLength(staffCount);
      });
      return queries.length;
    };
    const one = await countFor(
      '/api/v1/tenants/klinik-sehat/availability?serviceCode=SCALING&date=2026-12-10',
      1,
    );
    const twenty = await countFor(
      '/api/v1/tenants/studio-beban-a/availability?serviceCode=SESI-45&date=2026-12-10',
      20,
    );
    expect(one).toBe(4);
    expect(twenty).toBe(4);
  });
});
