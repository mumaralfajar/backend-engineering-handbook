// File: antrerapi-data/test/pagination.spec.ts
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { encodeBookingCursor } from '../src/booking/booking-cursor.js';
import type { BookingPageDto } from '../src/booking/booking.dto.js';
import { createPrismaPgConnection } from '../src/prisma/prisma-pg-factory.js';
import { seedBulk } from '../src/prisma/seed-bulk.js';
import { startTestApp, type TestApp } from './test-app.js';

const BULK = '/api/v1/tenants/studio-beban-a/bookings';
const SALON = '/api/v1/tenants/salon-melati/bookings';

describe('Pagination offset dan keyset', () => {
  let t: TestApp;
  let tenantId: string;

  beforeAll(async () => {
    t = await startTestApp('m24_nest_page');
    const connection = createPrismaPgConnection(t.ctx.schemaUrl);
    await seedBulk(connection.pool, 200);
    await connection.pool.end();
    tenantId = (await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'studio-beban-a' } })).id;
  });

  afterAll(async () => {
    await t?.close();
  });

  const get = async (url: string): Promise<BookingPageDto> =>
    (await request(t.app.getHttpServer()).get(url).expect(200)).body as BookingPageDto;

  it('menelusuri semua halaman tanpa duplikat atau baris terlewat walau startsAt kembar', async () => {
    const expected = await t.prisma.booking.findMany({
      where: { tenantId },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      select: { id: true, startsAt: true },
    });
    // 200 booking hanya punya 10 nilai startsAt: batas halaman jatuh di tengah nilai kembar.
    expect(new Set(expected.map((row) => row.startsAt.getTime())).size).toBe(10);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: BookingPageDto = await get(`${BULK}?limit=7${cursor ? `&cursor=${cursor}` : ''}`);
      seen.push(...page.data.map((row) => row.id));
      cursor = page.nextCursor;
    } while (cursor);

    expect(seen).toEqual(expected.map((row) => row.id));
  });

  it('halaman terakhir yang pas penuh tidak memberi nextCursor', async () => {
    const page = await get(`${BULK}?limit=100`);
    const last = await get(`${BULK}?limit=100&cursor=${page.nextCursor}`);
    expect(last.data).toHaveLength(100);
    expect(last.nextCursor).toBeNull();
  });

  it('booking baru menggeser offset (baris terulang) tetapi tidak menggeser keyset', async () => {
    const orderBy = [{ startsAt: 'desc' as const }, { id: 'desc' as const }];
    const offsetPage = (skip: number) =>
      t.prisma.booking.findMany({ where: { tenantId }, orderBy, skip, take: 5 });

    const firstOffset = await offsetPage(0);
    const firstKeyset = await get(`${BULK}?limit=5`);

    const template = await t.prisma.booking.findFirstOrThrow({ where: { tenantId } });
    const startsAt = new Date('2026-12-30T02:00:00.000Z');
    await t.prisma.booking.create({
      data: {
        tenantId,
        staffId: template.staffId,
        serviceId: template.serviceId,
        customerId: template.customerId,
        code: 'BARU',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 45 * 60_000),
        blockedUntil: new Date(startsAt.getTime() + 60 * 60_000),
        priceIdr: 1n,
      },
    });
    try {
      const secondOffset = await offsetPage(5);
      expect(secondOffset[0]?.id).toBe(firstOffset[4]?.id);

      const secondKeyset = await get(`${BULK}?limit=5&cursor=${firstKeyset.nextCursor}`);
      const firstIds = new Set(firstKeyset.data.map((row) => row.id));
      expect(secondKeyset.data.filter((row) => firstIds.has(row.id))).toEqual([]);
      // Halaman kedua keyset dimulai tepat sesudah baris kelima yang sudah dibaca.
      expect(secondKeyset.data[0]?.id).toBe(secondOffset[1]?.id);
    } finally {
      await t.prisma.booking.deleteMany({ where: { code: 'BARU' } });
    }
  });

  it('filter status, staf, pelanggan, dan tanggal lokal diterapkan', async () => {
    const pending = await get(`${SALON}?status=PENDING_PAYMENT`);
    expect(pending.data.map((row) => row.code)).toEqual(['SM-0003']);

    const day = await get(`${SALON}?from=2026-12-09&to=2026-12-09`);
    expect(day.data.map((row) => row.code).sort()).toEqual(['SM-0005', 'SM-0006']);

    const dina = await t.prisma.customer.findFirstOrThrow({ where: { name: 'Dina Contoh' } });
    const history = await get(`${SALON}?customerId=${dina.id}`);
    expect(history.data.map((row) => row.code).sort()).toEqual(['SM-0001', 'SM-0004']);

    // Batas tanggal mengikuti zona tenant: 06.30 WIB tanggal 10 masih 23.30 UTC tanggal 9.
    const early = await t.prisma.booking.findFirstOrThrow({ where: { code: 'SM-0001' } });
    await t.prisma.booking.update({
      where: { id: early.id },
      data: {
        startsAt: new Date('2026-12-09T23:30:00.000Z'),
        endsAt: new Date('2026-12-10T00:15:00.000Z'),
        blockedUntil: new Date('2026-12-10T00:30:00.000Z'),
      },
    });
    const tenth = await get(`${SALON}?from=2026-12-10&to=2026-12-10&staffId=${early.staffId}`);
    expect(tenth.data.map((row) => row.code).sort()).toEqual(['SM-0001', 'SM-0003']);
  });

  it('response tidak membawa nomor telepon dan priceIdr berupa string', async () => {
    const page = await get(`${SALON}?limit=1`);
    expect(Object.keys(page.data[0] ?? {}).sort()).toEqual([
      'code',
      'customerName',
      'endsAt',
      'id',
      'priceIdr',
      'serviceCode',
      'staffName',
      'startsAt',
      'status',
    ]);
    expect(typeof page.data[0]?.priceIdr).toBe('string');
  });

  it('cursor dan id milik tenant lain tidak membocorkan data', async () => {
    const bulkPage = await get(`${BULK}?limit=1`);
    const mixed = await get(`${SALON}?cursor=${bulkPage.nextCursor}`);
    expect(mixed.data.every((row) => row.code.startsWith('SM-'))).toBe(true);

    const gita = await t.prisma.staff.findFirstOrThrow({ where: { displayName: 'Gita Maharani' } });
    expect((await get(`${SALON}?staffId=${gita.id}`)).data).toEqual([]);
  });

  it('cursor tidak valid dijawab 400, bukan 500 atau halaman pertama', async () => {
    const encode = (value: string): string => Buffer.from(value).toString('base64url');
    const id = '019b0000-0000-7000-8000-000000000000';
    const valid = encodeBookingCursor({ startsAt: new Date('2026-12-10T00:00:00Z'), id });
    await get(`${SALON}?cursor=${valid}`);

    for (const cursor of [
      '',
      'abc',
      '%00',
      '!!!',
      `${valid}=`,
      encode('{}'),
      encode('[1]'),
      encode('null'),
      encode(`{"s":"kemarin","i":"${id}"}`),
      encode(`{"s":"2026-02-30T00:00:00.000Z","i":"${id}"}`),
      encode(`{"s":"0000-01-01T00:00:00.000Z","i":"${id}"}`),
      encode('{"s":"2026-12-10T00:00:00.000Z","i":"1 OR 1=1"}'),
      encode(`{"s":"2026-12-10T00:00:00.000Z","i":"${id}","x":1}`),
      'a'.repeat(201),
    ]) {
      await request(t.app.getHttpServer()).get(`${SALON}?cursor=${cursor}`).expect(400);
    }
  });

  it('parameter daftar yang tidak sah dijawab 400', async () => {
    for (const query of [
      'limit=0',
      'limit=101',
      'limit=2.5',
      'limit=abc',
      'status=confirmed',
      'status=SEMUA',
      'staffId=1',
      'customerId=x',
      'from=2026-13-01',
      'from=2026-02-30',
      'from=0000-01-01',
      'from=2026-12-11&to=2026-12-10',
      'page=2',
      'sort=code',
    ]) {
      await request(t.app.getHttpServer()).get(`${SALON}?${query}`).expect(400);
    }
    await request(t.app.getHttpServer()).get('/api/v1/tenants/tidak-ada/bookings').expect(404);
  });

  it('kolom mikrodetik yang dibaca sebagai Date membuat cursor mengulang baris', async () => {
    // created_at bertipe TIMESTAMPTZ(6), sedangkan Date JavaScript hanya sampai milidetik.
    await t.prisma.$executeRaw`
      UPDATE customers SET created_at = timestamptz '2026-12-01 00:00:00.000500+00'
      WHERE tenant_id = ${tenantId}::uuid`;
    const first = await t.prisma.customer.findFirstOrThrow({
      where: { tenantId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(first.createdAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');

    const next = await t.prisma.customer.findFirstOrThrow({
      where: {
        tenantId,
        OR: [{ createdAt: { gt: first.createdAt } }, { createdAt: first.createdAt, id: { gt: first.id } }],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    // Baris "berikutnya" ternyata baris yang sama.
    expect(next.id).toBe(first.id);
  });
});
