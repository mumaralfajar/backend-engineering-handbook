// File: antrerapi-pipeline/test/cors.e2e.spec.ts
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseAllowedOrigins } from '../src/http/cors.js';
import { HealthController } from '../src/http/health.controller.js';
import { createTestApp, type TestApp } from './test-app.js';

const ALLOWED = 'https://salon-melati.antrerapi.test';
const FOREIGN = 'https://situs-lain.example.com';

describe('CORS', () => {
  let ctx: TestApp;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('menjawab preflight 204 tanpa tenant, guard, maupun log request', async () => {
    ctx.clear();
    const res = await http()
      .options('/bookings')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-tenant')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-headers']).toBe(
      'Content-Type,X-Tenant,X-Request-Id',
    );
    expect(res.headers['access-control-max-age']).toBe('600');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(ctx.rawLines).toHaveLength(0);
  });

  it('mengekspos X-Request-Id ke origin yang diizinkan', async () => {
    const res = await http().get('/health').set('Origin', ALLOWED).expect(200);

    expect(res.headers['access-control-expose-headers']).toBe('X-Request-Id');
    expect(res.headers['vary']).toContain('Origin');
  });

  it('tidak memberi izin ke origin asing, tetapi server tetap menjalankan handler', async () => {
    const res = await http()
      .post('/bookings')
      .set('Origin', FOREIGN)
      .set('X-Tenant', 'salon-melati')
      .send({
        customerName: 'Bima Wijaya',
        serviceCode: 'CREAMBATH',
        startsAt: '2026-12-15T09:00:00+07:00',
      })
      .expect(201);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('menolak POST form lintas origin yang tidak memicu preflight', async () => {
    const list = () => http().get('/bookings').set('X-Tenant', 'salon-melati');
    const before = (await list().expect(200)).body.length;
    const form = 'customerName=Penyerang&serviceCode=CUT-BASIC&startsAt=2026-12-15T09:00:00Z';

    for (const type of ['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data']) {
      await http()
        .post('/bookings')
        .set('Host', 'salon-melati.antrerapi.test')
        .set('Origin', FOREIGN)
        .set('Content-Type', type)
        .send(form)
        .expect(415);
    }
    // POST tanpa body dan tanpa Content-Type juga request sederhana.
    await http()
      .post('/bookings/BKG-1/deposit-quote')
      .set('Host', 'salon-melati.antrerapi.test')
      .expect(415);

    expect((await list().expect(200)).body).toHaveLength(before);
  });

  it('menerima Content-Type JSON yang membawa parameter charset', async () => {
    await http()
      .post('/bookings')
      .set('X-Tenant', 'salon-melati')
      .set('Content-Type', 'application/json; charset=utf-8')
      .send(
        JSON.stringify({
          customerName: 'Bima Wijaya',
          serviceCode: 'CREAMBATH',
          startsAt: '2026-12-15T09:00:00+07:00',
        }),
      )
      .expect(201);
  });

  it('enableCors tanpa opsi mengizinkan semua origin', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    app.enableCors();
    await app.init();

    try {
      const res = await request(app.getHttpServer()).get('/health').set('Origin', FOREIGN);
      expect(res.headers['access-control-allow-origin']).toBe('*');
    } finally {
      await app.close();
    }
  });

  it('menolak konfigurasi origin dengan wildcard, skema non-http, atau garis miring di akhir', () => {
    expect(() => parseAllowedOrigins('*')).toThrow('tidak valid');
    expect(() => parseAllowedOrigins('https://*.antrerapi.test')).toThrow('tidak valid');
    expect(() => parseAllowedOrigins(`${ALLOWED}/`)).toThrow('tidak valid');
    expect(() => parseAllowedOrigins('ftp://example.com')).toThrow('tidak valid');
    expect(() => parseAllowedOrigins('ws://localhost:3000')).toThrow('tidak valid');
    expect(parseAllowedOrigins(` ${ALLOWED} , http://localhost:5173`)).toHaveLength(2);
  });
});
