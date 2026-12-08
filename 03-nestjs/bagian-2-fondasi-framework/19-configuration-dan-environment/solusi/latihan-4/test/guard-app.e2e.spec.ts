import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { GuardAppModule } from '../src/guard-app.module.js';

describe('Latihan 4 — Production Guard Schema (E2E)', () => {
  it('menolak startup production bila HTTP/secret pendek dan menerima konfigurasi HTTPS sah', async () => {
    const prevEnv = {
      NODE_ENV: process.env['NODE_ENV'],
      PUBLIC_ORIGIN: process.env['PUBLIC_ORIGIN'],
      WEBHOOK_SECRET: process.env['WEBHOOK_SECRET'],
    };

    try {
      process.env['NODE_ENV'] = 'production';
      process.env['PUBLIC_ORIGIN'] = 'http://antrerapi.test';
      process.env['WEBHOOK_SECRET'] = 'pendek-sekali';

      await expect(GuardAppModule.register()).rejects.toThrowError(
        /PUBLIC_ORIGIN.*WEBHOOK_SECRET/,
      );

      process.env['PUBLIC_ORIGIN'] = 'https://api.antrerapi.test';
      process.env['WEBHOOK_SECRET'] = 'prod-webhook-secret-minimum-32-chars-ok';

      const moduleRef = await Test.createTestingModule({
        imports: [await GuardAppModule.register()],
      }).compile();

      const app = moduleRef.createNestApplication();
      await app.init();

      const res = await request(app.getHttpServer())
        .get('/api/v1/guard/status')
        .expect(200);

      expect(res.body).toEqual({
        env: 'production',
        origin: 'https://api.antrerapi.test',
        secretReady: true,
      });

      await app.close();
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
