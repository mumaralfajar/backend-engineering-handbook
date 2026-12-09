// File: antrerapi-data/test/catalog-api.e2e.spec.ts
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedAntreRapi } from '../src/prisma/seed.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
  resolveAppRoot,
  runPrismaMigrateDeploy,
} from './pg-schema-helper.js';

describe('Catalog HTTP API (NestJS 12 + Prisma 7)', () => {
  let ctx: EphemeralSchemaContext;
  let app: INestApplication;

  beforeAll(async () => {
    ctx = await createEphemeralSchema('m24_nest_api');
    runPrismaMigrateDeploy(resolveAppRoot(), ctx.schemaUrl);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot(ctx.schemaUrl)],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    await seedAntreRapi(app.get(PrismaService));
  });

  afterAll(async () => {
    // beforeAll bisa gagal di tengah jalan; schema tetap harus dibuang.
    try {
      await app?.close();
    } finally {
      await ctx?.cleanup();
    }
  });

  it('GET /api/v1/tenants/salon-melati/services mengembalikan 200 dan priceIdr string aman JSON', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/salon-melati/services')
      .expect(200);

    const { data: body } = res.body as { data: Array<{ code: string; priceIdr: string }> };
    expect(body).toHaveLength(2);
    expect(body[0]?.priceIdr).toBe('120000');
  });

  it('POST layanan baru lalu POST duplikat mengembalikan 201 kemudian 409', async () => {
    const payload = {
      code: 'MANICURE',
      name: 'Manicure Kuku',
      durationMinutes: 45,
      bufferMinutes: 10,
      priceIdr: '95000',
    };

    const created = await request(app.getHttpServer())
      .post('/api/v1/tenants/salon-melati/services')
      .send(payload)
      .expect(201);
    expect((created.body as { priceIdr: string }).priceIdr).toBe('95000');

    await request(app.getHttpServer())
      .post('/api/v1/tenants/salon-melati/services')
      .send(payload)
      .expect(409);
  });

  it('PATCH memperbarui harga layanan lalu GET mengembalikan nilai terbaru', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/tenants/salon-melati/services/POTONG-RAMBUT')
      .send({ priceIdr: '85000' })
      .expect(200);

    const fetched = await request(app.getHttpServer())
      .get('/api/v1/tenants/salon-melati/services/POTONG-RAMBUT')
      .expect(200);
    expect((fetched.body as { priceIdr: string }).priceIdr).toBe('85000');
  });

  it('POST dengan harga negatif ditolak validasi Zod dengan 400 Bad Request', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/salon-melati/services')
      .send({
        code: 'SALAH',
        name: 'Tidak Valid',
        durationMinutes: 30,
        priceIdr: -1000,
      })
      .expect(400);
  });

  it('tenant lain tidak bisa membaca, mengubah, atau menghapus layanan milik salon-melati', async () => {
    const own = '/api/v1/tenants/salon-melati/services/CREAMBATH';
    const foreign = '/api/v1/tenants/klinik-sehat/services/CREAMBATH';
    const before = await request(app.getHttpServer()).get(own).expect(200);

    await request(app.getHttpServer()).get(foreign).expect(404);
    await request(app.getHttpServer()).patch(foreign).send({ priceIdr: '1' }).expect(404);
    await request(app.getHttpServer()).delete(foreign).expect(404);

    const after = await request(app.getHttpServer()).get(own).expect(200);
    expect(after.body).toEqual(before.body);
  });

  it('priceIdr di atas Number.MAX_SAFE_INTEGER tersimpan utuh sampai batas BIGINT', async () => {
    for (const [code, priceIdr] of [
      ['PRESISI', '9007199254740993'],
      ['BATAS-BIGINT', '9223372036854775807'],
    ] as const) {
      await request(app.getHttpServer())
        .post('/api/v1/tenants/klinik-sehat/services')
        .send({ code, name: 'Uji Presisi', durationMinutes: 30, priceIdr })
        .expect(201);
      const fetched = await request(app.getHttpServer())
        .get(`/api/v1/tenants/klinik-sehat/services/${code}`)
        .expect(200);
      expect((fetched.body as { priceIdr: string }).priceIdr).toBe(priceIdr);
    }
  });

  it('priceIdr di luar jangkauan BIGINT atau safe integer dijawab 400, bukan 500', async () => {
    const base = { code: 'KEBESARAN', name: 'Terlalu Besar', durationMinutes: 30 };
    for (const priceIdr of ['9223372036854775808', '99999999999999999999', '', '  ', '1.5', 1e20, null]) {
      await request(app.getHttpServer())
        .post('/api/v1/tenants/salon-melati/services')
        .send({ ...base, priceIdr })
        .expect(400);
    }
    await request(app.getHttpServer())
      .patch('/api/v1/tenants/salon-melati/services/CREAMBATH')
      .send({ priceIdr: '9223372036854775808' })
      .expect(400);
  });

  it('code dan name yang tidak sah dijawab 400, bukan 500', async () => {
    const valid = { code: 'VALID-1', name: 'Nama Valid', durationMinutes: 30, priceIdr: '1000' };
    for (const override of [
      { code: '\u00df'.repeat(32) },
      { code: 'a/b c' },
      { code: '   ' },
      { code: null },
      { name: 'a\u0000b' },
      { name: '   ' },
    ]) {
      await request(app.getHttpServer())
        .post('/api/v1/tenants/salon-melati/services')
        .send({ ...valid, ...override })
        .expect(400);
    }
    await request(app.getHttpServer())
      .patch('/api/v1/tenants/salon-melati/services/CREAMBATH')
      .send({ name: 'a\u0000b' })
      .expect(400);
  });

  it('offset pagination katalog: halaman berisi sesuai size, parameter salah dijawab 400', async () => {
    const services = '/api/v1/tenants/salon-melati/services';
    const second = await request(app.getHttpServer()).get(`${services}?page=2&size=1`).expect(200);
    expect(second.body).toMatchObject({ page: 2, size: 1, data: [{ code: 'MANICURE' }] });
    expect((second.body as { total: number }).total).toBeGreaterThanOrEqual(3);
    for (const query of ['page=0', 'page=-1', 'page=1e3', 'page=10001', 'size=101', 'size=', 'size=1&size=2', 'sort=name']) {
      await request(app.getHttpServer()).get(`${services}?${query}`).expect(400);
    }
  });

  it('slug atau code di path yang tidak mungkin ada dijawab 404', async () => {
    await request(app.getHttpServer()).get('/api/v1/tenants/%00/services').expect(404);
    await request(app.getHttpServer()).get('/api/v1/tenants/salon-melati/services/%00').expect(404);
    await request(app.getHttpServer())
      .patch('/api/v1/tenants/salon-melati/services/%00')
      .send({ priceIdr: '1' })
      .expect(404);
    await request(app.getHttpServer()).delete('/api/v1/tenants/salon-melati/services/%00').expect(404);
  });

  it('layanan yang dinonaktifkan hilang dari daftar tetapi masih bisa dibaca per code', async () => {
    const services = '/api/v1/tenants/klinik-sehat/services';
    await request(app.getHttpServer())
      .post(services)
      .send({ code: 'NONAKTIF', name: 'Akan Dinonaktifkan', durationMinutes: 30, priceIdr: 1000 })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`${services}/NONAKTIF`)
      .send({ isActive: false })
      .expect(200);

    const list = await request(app.getHttpServer()).get(services).expect(200);
    const codes = (list.body as { data: Array<{ code: string }> }).data.map((item) => item.code);
    expect(codes).not.toContain('NONAKTIF');
    expect(codes).toContain('SCALING');

    const one = await request(app.getHttpServer()).get(`${services}/NONAKTIF`).expect(200);
    expect((one.body as { isActive: boolean }).isActive).toBe(false);
  });
});
