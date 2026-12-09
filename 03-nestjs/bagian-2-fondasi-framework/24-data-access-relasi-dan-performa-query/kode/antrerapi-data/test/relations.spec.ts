// File: antrerapi-data/test/relations.spec.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient as ImplicitClient } from '../src/generated/implicit/client.js';
import { createPrismaPgConnection } from '../src/prisma/prisma-pg-factory.js';
import {
  createEphemeralSchema,
  resolveAppRoot,
  runPrismaCli,
} from './pg-schema-helper.js';
import { recordQueries } from './query-recorder.js';
import { startTestApp, type TestApp } from './test-app.js';

describe('Relasi Prisma dan isolasi tenant', () => {
  let t: TestApp;
  let salon: { id: string };
  let klinik: { id: string };
  let ayu: { id: string };
  let gita: { id: string };

  beforeAll(async () => {
    t = await startTestApp('m24_nest_rel');
    salon = await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'salon-melati' } });
    klinik = await t.prisma.tenant.findUniqueOrThrow({ where: { slug: 'klinik-sehat' } });
    ayu = await t.prisma.staff.findFirstOrThrow({ where: { displayName: 'Ayu Lestari' } });
    gita = await t.prisma.staff.findFirstOrThrow({ where: { displayName: 'Gita Maharani' } });
  });

  afterAll(async () => {
    await t?.close();
  });

  const bookingTimes = {
    startsAt: new Date('2026-12-11T02:00:00.000Z'),
    endsAt: new Date('2026-12-11T02:45:00.000Z'),
    blockedUntil: new Date('2026-12-11T03:00:00.000Z'),
    priceIdr: 1000n,
  };

  async function foreignIds(tenantId: string) {
    const staff = await t.prisma.staff.findFirstOrThrow({ where: { tenantId } });
    const service = await t.prisma.serviceItem.findFirstOrThrow({ where: { tenantId } });
    const customer = await t.prisma.customer.findFirstOrThrow({ where: { tenantId } });
    return { staffId: staff.id, serviceId: service.id, customerId: customer.id };
  }

  it('include membawa semua kolom, select hanya kolom yang diminta', async () => {
    const included = await recordQueries(t.prisma, () =>
      t.prisma.booking.findMany({ where: { tenantId: salon.id }, include: { customer: true } }),
    );
    const selected = await recordQueries(t.prisma, () =>
      t.prisma.booking.findMany({
        where: { tenantId: salon.id },
        select: { code: true, customer: { select: { name: true } } },
      }),
    );
    expect(included).toHaveLength(2);
    expect(selected).toHaveLength(2);
    expect(included[1]?.sql).toContain('phone_e164');
    expect(selected[1]?.sql).toContain('"name"');
    expect(selected[1]?.sql).not.toContain('phone_e164');
    expect(selected[0]?.sql).not.toContain('price_idr');
    // Query relasi dengan composite foreign key menyaring tenant_id juga.
    expect(selected[1]?.sql).toMatch(/"tenant_id" IN/);
  });

  it('nilai skalar lintas tenant ditolak composite foreign key (P2003)', async () => {
    const foreign = await foreignIds(klinik.id);
    const own = await foreignIds(salon.id);
    for (const mixed of [
      { ...own, staffId: foreign.staffId },
      { ...own, serviceId: foreign.serviceId },
      { ...own, customerId: foreign.customerId },
    ]) {
      await expect(
        t.prisma.booking.create({
          data: { tenantId: salon.id, code: 'LINTAS', ...bookingTimes, ...mixed },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
    }
    expect(await t.prisma.booking.count({ where: { code: 'LINTAS' } })).toBe(0);
  });

  it('database menolak baris lintas tenant juga lewat SQL biasa (23503)', async () => {
    await expect(
      t.prisma.$executeRaw`
        INSERT INTO staff_services (tenant_id, staff_id, service_id)
        SELECT ${salon.id}::uuid, ${ayu.id}::uuid, id FROM service_items
        WHERE tenant_id = ${klinik.id}::uuid`,
    ).rejects.toThrow(/staff_services_tenant_id_service_id_fkey/);
  });

  it('connect berdasarkan id saja menulis booking ke tenant pemilik id, tanpa error', async () => {
    // Skenario: request untuk salon-melati, tetapi ketiga id di body milik klinik-sehat.
    const foreign = await foreignIds(klinik.id);
    const created = await t.prisma.booking.create({
      data: {
        code: 'NYASAR',
        ...bookingTimes,
        staff: { connect: { id: foreign.staffId } },
        service: { connect: { id: foreign.serviceId } },
        customer: { connect: { id: foreign.customerId } },
      },
      select: { tenantId: true },
    });
    expect(created.tenantId).toBe(klinik.id);
    await t.prisma.booking.deleteMany({ where: { code: 'NYASAR' } });
  });

  it('connect yang menyertakan tenantId menolak id tenant lain (P2025)', async () => {
    const foreign = await foreignIds(klinik.id);
    const tenantId = salon.id;
    await expect(
      t.prisma.booking.create({
        data: {
          code: 'NYASAR-2',
          ...bookingTimes,
          staff: { connect: { tenantId_id: { tenantId, id: foreign.staffId } } },
          service: { connect: { tenantId_id: { tenantId, id: foreign.serviceId } } },
          customer: { connect: { tenantId_id: { tenantId, id: foreign.customerId } } },
        },
      }),
    ).rejects.toMatchObject({ code: 'P2025' });
    expect(await t.prisma.booking.count({ where: { code: 'NYASAR-2' } })).toBe(0);
  });

  it('nested write many-to-many lintas tenant ditolak dan seluruhnya di-rollback', async () => {
    const foreign = await foreignIds(klinik.id);
    await expect(
      t.prisma.staff.create({
        data: {
          tenantId: salon.id,
          displayName: 'Staf Percobaan',
          serviceLinks: { create: { service: { connect: { id: foreign.serviceId } } } },
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await t.prisma.staff.count({ where: { displayName: 'Staf Percobaan' } })).toBe(0);
  });

  it('endpoint assign menjawab 404 untuk id atau kode tenant lain dan idempoten', async () => {
    const server = t.app.getHttpServer();
    const base = '/api/v1/tenants/salon-melati/staff';
    const before = await t.prisma.staffService.count();
    await request(server).put(`${base}/${gita.id}/services/CREAMBATH`).expect(404);
    await request(server).put(`${base}/${ayu.id}/services/SCALING`).expect(404);
    await request(server).put(`${base}/bukan-uuid/services/CREAMBATH`).expect(404);
    await request(server).put(`${base}/${ayu.id}/services/%00`).expect(404);
    await request(server).put(`${base}/${ayu.id}/services/${'x'.repeat(33)}`).expect(404);
    await request(server).put(`${base}/${ayu.id}/services/CREAMBATH`).expect(204);
    await request(server).put(`${base}/${ayu.id}/services/creambath`).expect(204);
    expect(await t.prisma.staffService.count()).toBe(before);

    const bima = await t.prisma.staff.findFirstOrThrow({ where: { displayName: 'Bima Saputra' } });
    await request(server).put(`${base}/${bima.id}/services/CREAMBATH`).expect(204);
    expect(await t.prisma.staffService.count()).toBe(before + 1);
  });

  it('GET staff mengembalikan kemampuan hanya milik tenant di path', async () => {
    const res = await request(t.app.getHttpServer())
      .get('/api/v1/tenants/klinik-sehat/staff')
      .expect(200);
    expect(res.body).toMatchObject({
      total: 1,
      data: [{ displayName: 'Gita Maharani', serviceCodes: ['SCALING'] }],
    });
  });

  it('implicit many-to-many tidak punya tenant_id sehingga lintas tenant diterima', async () => {
    const ctx = await createEphemeralSchema('m24_nest_impl');
    const { pool, adapter } = createPrismaPgConnection(ctx.schemaUrl);
    const implicit = new ImplicitClient({ adapter });
    try {
      const file = path.join(resolveAppRoot(), 'prisma', 'compare', 'implicit.prisma');
      expect(readFileSync(file, 'utf8')).toContain('services ServiceItem[]');
      // DDL yang dibuat Prisma untuk relasi implicit.
      const ddl = runPrismaCli(
        resolveAppRoot(),
        ['migrate', 'diff', '--from-empty', '--to-schema', file, '--script'],
        ctx.schemaUrl,
      );
      expect(ddl).toContain('CREATE TABLE');
      expect(ddl).toContain('"_ServiceItemToStaff"');
      expect(ddl).not.toMatch(/_ServiceItemToStaff[^;]*tenant_id/);
      await pool.query(ddl.slice(ddl.indexOf('-- CreateTable')));

      const staffOfA = await implicit.staff.create({
        data: { tenantId: salon.id, name: 'Staf A' },
      });
      const serviceOfB = await implicit.serviceItem.create({
        data: { tenantId: klinik.id, code: 'MILIK-B' },
      });
      const linked = await implicit.staff.update({
        where: { id: staffOfA.id },
        data: { services: { connect: { id: serviceOfB.id } } },
        include: { services: true },
      });
      expect(linked.services.map((service) => service.tenantId)).toEqual([klinik.id]);
    } finally {
      await implicit.$disconnect();
      await pool.end();
      await ctx.cleanup();
    }
  });
});
