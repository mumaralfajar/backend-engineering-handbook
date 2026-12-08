// File: antrerapi-pipeline/test/pipeline.e2e.spec.ts
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './test-app.js';

const UUID = /^[0-9a-f-]{36}$/;

const booking = {
  customerName: 'Nadia Kartika',
  serviceCode: 'CUT-BASIC',
  startsAt: '2026-12-14T10:00:00+07:00',
};

describe('Pipeline AntreRapi', () => {
  let ctx: TestApp;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(() => {
    ctx.clear();
  });

  describe('correlation ID', () => {
    it('memakai X-Request-Id dari client di header response dan semua log request', async () => {
      const res = await http()
        .post('/bookings')
        .set('X-Tenant', 'salon-melati')
        .set('X-Request-Id', 'web-0000-aaaa')
        .send(booking)
        .expect(201);

      expect(res.headers['x-request-id']).toBe('web-0000-aaaa');
      const lines = ctx.logs();
      expect(lines.map((line) => line.msg)).toEqual([
        'booking dibuat',
        'handler selesai',
        'request completed',
      ]);
      for (const line of lines) {
        expect(line).toMatchObject({ requestId: 'web-0000-aaaa', tenant: 'salon-melati' });
      }
    });

    it('membuat UUID baru bila header kosong atau tidak aman', async () => {
      const missing = await http().get('/health').expect(200);
      const unsafe = await http().get('/health').set('X-Request-Id', 'a b<script>').expect(200);

      expect(missing.headers['x-request-id']).toMatch(UUID);
      expect(unsafe.headers['x-request-id']).toMatch(UUID);
    });

    it('hanya menerima ID sepanjang 8 sampai 64 karakter', async () => {
      const echoed = async (id: string) =>
        (await http().get('/health').set('X-Request-Id', id).expect(200)).headers['x-request-id'];

      expect(await echoed('a'.repeat(8))).toBe('a'.repeat(8));
      expect(await echoed('a'.repeat(64))).toBe('a'.repeat(64));
      expect(await echoed('a'.repeat(7))).toMatch(UUID);
      expect(await echoed('a'.repeat(65))).toMatch(UUID);
    });

    it('tidak menulis key requestId dua kali di satu baris log', async () => {
      await http().get('/health').expect(200);

      expect(ctx.rawLines).toHaveLength(1);
      expect(ctx.rawLines[0]?.match(/"requestId":/g)).toHaveLength(1);
    });

    it('tidak mencampur konteks antar-request yang berjalan bersamaan', async () => {
      const ids = Array.from({ length: 20 }, (_, i) => `parallel-${String(i).padStart(4, '0')}`);
      const tenantOf = (i: number) => (i % 2 === 0 ? 'salon-melati' : 'studio-senja');

      await Promise.all(
        ids.map((id, i) =>
          http()
            .post('/bookings')
            .set('X-Tenant', tenantOf(i))
            .set('X-Request-Id', id)
            .send(booking)
            .expect(201),
        ),
      );

      const created = ctx.logs().filter((line) => line.msg === 'booking dibuat');
      expect(created).toHaveLength(20);
      for (const line of created) {
        const index = ids.indexOf(String(line['requestId']));
        expect(line['tenant']).toBe(tenantOf(index));
      }
      expect(new Set(created.map((line) => line['requestId'])).size).toBe(20);
    });

    it('menyertakan requestId di Problem Details', async () => {
      const res = await http().get('/bookings').set('X-Request-Id', 'web-0000-bbbb').expect(400);

      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body.requestId).toBe('web-0000-bbbb');
    });
  });

  describe('tenant resolution', () => {
    it('membaca tenant dari subdomain', async () => {
      await http().get('/bookings').set('Host', 'studio-senja.antrerapi.test').expect(200);

      expect(ctx.logs().at(-1)).toMatchObject({ tenant: 'studio-senja' });
    });

    it('menolak tenant asing dengan 404 dan header yang bertentangan dengan 400', async () => {
      await http().get('/bookings').set('X-Tenant', 'tidak-ada').expect(404);
      await http()
        .get('/bookings')
        .set('Host', 'studio-senja.antrerapi.test')
        .set('X-Tenant', 'salon-melati')
        .expect(400);

      expect(ctx.logs().map((line) => line['level'])).toEqual([40, 40]);
    });

    it('memperlakukan Host ber-titik akhir sama dengan subdomain biasa', async () => {
      const host = 'studio-senja.antrerapi.test.';
      await http().get('/bookings').set('Host', host).set('X-Tenant', 'salon-melati').expect(400);
      await http().get('/bookings').set('Host', `${host}:3000`).expect(200);

      expect(ctx.logs().at(-1)).toMatchObject({ tenant: 'studio-senja' });
    });

    it('tidak mewajibkan tenant untuk /health', async () => {
      await http().get('/health').expect(200);
    });
  });

  describe('guard dan pipe', () => {
    it('menolak fitur DP untuk tenant tanpa fitur sebelum handler berjalan', async () => {
      await http()
        .post('/bookings/BKG-1/deposit-quote')
        .set('X-Tenant', 'studio-senja')
        .set('Content-Type', 'application/json')
        .expect(403);

      expect(ctx.logs().map((line) => line.msg)).toEqual(['request completed']);
    });

    it('menghitung DP 30% yang dibulatkan ke atas untuk tenant dengan fitur', async () => {
      const created = await http()
        .post('/bookings')
        .set('X-Tenant', 'salon-melati')
        .send(booking)
        .expect(201);

      const res = await http()
        .post(`/bookings/${created.body.id}/deposit-quote`)
        .set('X-Tenant', 'salon-melati')
        .set('Content-Type', 'application/json')
        .expect(201);

      expect(res.body.depositIdr).toBe('26000');
    });

    it('mencatat interceptor dengan outcome error saat pipe validasi menolak body', async () => {
      await http().post('/bookings').set('X-Tenant', 'salon-melati').send({}).expect(400);

      expect(ctx.logs()[0]).toMatchObject({
        msg: 'handler selesai',
        handler: 'BookingsController.create',
        outcome: 'error',
      });
    });
  });

  describe('isi log', () => {
    it('menyensor header rahasia dan membuang query string', async () => {
      await http()
        .get('/health?phone=%2B628120000001')
        .set('Authorization', 'Bearer rahasia-contoh')
        .set('Cookie', 'session=rahasia-contoh')
        .set('X-Api-Key', 'rahasia-contoh')
        .expect(200);

      const raw = ctx.rawLines.join('');
      expect(raw).not.toContain('rahasia-contoh');
      expect(raw).not.toContain('628120000001');
      expect(ctx.logs()[0]).toMatchObject({
        req: {
          url: '/health',
          headers: {
            authorization: '[REDACTED]',
            cookie: '[REDACTED]',
            'x-api-key': '[REDACTED]',
          },
        },
      });
    });

    it('hanya mencatat header yang diizinkan dan memotong yang kepanjangan', async () => {
      await http()
        .post('/bookings')
        .set('X-Tenant', 'salon-melati')
        .set('X-Request-Id', `${'A'.repeat(4000)} <injected>`)
        .set('User-Agent', 'U'.repeat(4000))
        .set('Referer', 'https://app.test/reset?token=token-contoh')
        .set('Proxy-Authorization', 'Basic proxy-contoh')
        .send(booking)
        .expect(201);

      const raw = ctx.rawLines.join('');
      expect(raw).not.toContain('A'.repeat(65));
      expect(raw).not.toContain('U'.repeat(201));
      expect(raw).toContain('U'.repeat(200));
      expect(raw).not.toContain('token-contoh');
      expect(raw).not.toContain('proxy-contoh');
    });

    it('tetap memberi requestId saat JSON rusak ditolak sebelum middleware Pino', async () => {
      const res = await http()
        .post('/bookings?token=rahasia-contoh')
        .set('Content-Type', 'application/json')
        .set('X-Request-Id', 'web-0000-cccc')
        .send('{"customerName":')
        .expect(400);

      expect(res.headers['x-request-id']).toBe('web-0000-cccc');
      expect(res.body.requestId).toBe('web-0000-cccc');
      const lines = ctx.logs();
      expect(lines.map((line) => line.msg)).toEqual(['request ditolak sebelum pipeline']);
      expect(lines[0]).toMatchObject({
        requestId: 'web-0000-cccc',
        method: 'POST',
        path: '/bookings',
        status: 400,
      });
      expect(ctx.rawLines.join('')).not.toContain('rahasia-contoh');
    });

    it('mencatat path dengan encoding rusak hanya sebagai warn dari filter', async () => {
      await http().get('/%ZZ').expect(400);

      expect(ctx.logs().map((line) => [line.msg, line['path']])).toEqual([
        ['request ditolak sebelum pipeline', '/%ZZ'],
      ]);
    });

    it('hanya menulis satu baris warn untuk body kebesaran dan encoding asing', async () => {
      await http()
        .post('/bookings')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ customerName: 'x'.repeat(200_000) }))
        .expect(413);
      await http()
        .post('/bookings')
        .set('Content-Type', 'application/json; charset=latin-9')
        .send('{}')
        .expect(415);

      expect(ctx.logs().map((line) => [line.msg, line['status']])).toEqual([
        ['request ditolak sebelum pipeline', 413],
        ['request ditolak sebelum pipeline', 415],
      ]);
    });
  });
});
