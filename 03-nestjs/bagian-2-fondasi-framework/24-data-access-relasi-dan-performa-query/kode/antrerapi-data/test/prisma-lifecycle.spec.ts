// File: antrerapi-data/test/prisma-lifecycle.spec.ts
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { createApp } from '../src/create-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { seedAntreRapi } from '../src/prisma/seed.js';
import {
  createEphemeralSchema,
  type EphemeralSchemaContext,
  resolveAppRoot,
  runPrismaMigrateDeploy,
} from './pg-schema-helper.js';

function getStatusAndBody(port: number, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    // agent: false membuat koneksi sekali pakai, sehingga close() tidak menunggu keep-alive.
    const req = httpRequest({ host: '127.0.0.1', port, path, agent: false }, (res) => {
      let body = '';
      res.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('Lifecycle PrismaService (startup fail-fast dan shutdown)', () => {
  let ctx: EphemeralSchemaContext;

  beforeAll(async () => {
    ctx = await createEphemeralSchema('m24_nest_life');
    runPrismaMigrateDeploy(resolveAppRoot(), ctx.schemaUrl);
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('init menolak password salah dan database yang tidak ada', async () => {
    const wrongPassword = new URL(ctx.schemaUrl);
    wrongPassword.password = 'password-sengaja-salah';
    const wrongDatabase = new URL(ctx.schemaUrl);
    wrongDatabase.pathname = '/database_yang_tidak_ada';

    for (const [url, message] of [
      [wrongPassword, /password authentication failed/],
      [wrongDatabase, /does not exist/],
    ] as const) {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule.forRoot(url.toString())],
      }).compile();
      try {
        await expect(moduleRef.init()).rejects.toThrow(message);
      } finally {
        await moduleRef.close();
      }
    }
  });

  it('request yang sedang diproses tetap dijawab 200 saat aplikasi ditutup', async () => {
    const app = await createApp(ctx.schemaUrl, { logger: false });
    const locker = new Pool({ connectionString: ctx.schemaUrl, max: 2 });
    const lockClient = await locker.connect();
    let closing: Promise<void> | undefined;
    try {
      await app.listen(0, '127.0.0.1');
      await seedAntreRapi(app.get(PrismaService));
      const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();

      // Tahan query pertama request di database sampai close() sudah berjalan.
      await lockClient.query('BEGIN');
      await lockClient.query(`LOCK TABLE "${ctx.schemaName}"."tenants" IN ACCESS EXCLUSIVE MODE`);
      const inFlight = getStatusAndBody(port, '/api/v1/tenants/salon-melati/services');

      let waiting = 0;
      for (let attempt = 0; attempt < 100 && waiting === 0; attempt += 1) {
        await sleep(20);
        const result = await locker.query<{ total: number }>(
          'SELECT COUNT(*)::int AS total FROM pg_locks WHERE NOT granted AND relation = $1::regclass',
          [`"${ctx.schemaName}"."tenants"`],
        );
        waiting = result.rows[0]?.total ?? 0;
      }
      expect(waiting).toBe(1);

      closing = app.close();
      await sleep(200);
      await lockClient.query('COMMIT');

      const response = await inFlight;
      expect(response.status).toBe(200);
      const codes = (JSON.parse(response.body) as { data: Array<{ code: string }> }).data.map(
        (item) => item.code,
      );
      expect(codes).toEqual(['CREAMBATH', 'POTONG-RAMBUT']);
    } finally {
      lockClient.release(true);
      await locker.end();
      await (closing ?? app.close());
    }
  });

  it('createApp mendaftarkan handler SIGTERM lewat enableShutdownHooks', async () => {
    const before = process.listenerCount('SIGTERM');
    const app = await createApp(ctx.schemaUrl, { logger: false });
    try {
      await app.init();
      expect(process.listenerCount('SIGTERM')).toBe(before + 1);
    } finally {
      await app.close();
    }
    expect(process.listenerCount('SIGTERM')).toBe(before);
  });
});
