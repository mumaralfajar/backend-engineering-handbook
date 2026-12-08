import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Rfc9457Filter, SlotCheckController } from '../src/rfc9457.filter.js';

describe('Latihan 3 · Global @Catch() RFC 9457 Filter', () => {
  it('mengembalikan application/problem+json untuk 409 dan menyanitasi 500', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SlotCheckController],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useGlobalFilters(new Rfc9457Filter());
    await app.init();

    try {
      const conflict = await request(app.getHttpServer()).get('/slots/conflict');
      expect(conflict.status).toBe(409);
      expect(conflict.headers['content-type']).toContain('application/problem+json');
      expect(conflict.body.status).toBe(409);

      const crash = await request(app.getHttpServer()).get('/slots/crash');
      expect(crash.status).toBe(500);
      expect(crash.headers['content-type']).toContain('application/problem+json');
      expect(JSON.stringify(crash.body)).not.toContain('PG_PASSWORD');
    } finally {
      await app.close();
    }
  });
});
