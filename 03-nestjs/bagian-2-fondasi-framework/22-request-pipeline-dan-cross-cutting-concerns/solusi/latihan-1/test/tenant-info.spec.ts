// File: latihan-1/test/tenant-info.spec.ts
import 'reflect-metadata';
import type { ArgumentMetadata, PipeTransform } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TenantInfoController } from '../src/tenant-info.controller.js';

describe('Latihan 1 · Custom param decorator', () => {
  it('mengambil tenant utuh atau satu property, dan pipe global ikut memprosesnya', async () => {
    const seen: ArgumentMetadata[] = [];
    const spyPipe: PipeTransform = {
      transform(value: unknown, metadata: ArgumentMetadata) {
        seen.push(metadata);
        return value;
      },
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [TenantInfoController],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    app.use((req: { tenant?: unknown }, _res: unknown, next: () => void) => {
      req.tenant = { slug: 'studio-senja', timeZone: 'Asia/Makassar' };
      next();
    });
    app.useGlobalPipes(spyPipe);
    await app.init();

    try {
      const whole = await request(app.getHttpServer()).get('/tenant').expect(200);
      const zone = await request(app.getHttpServer()).get('/tenant/time-zone').expect(200);

      expect(whole.body.slug).toBe('studio-senja');
      expect(zone.body).toEqual({ timeZone: 'Asia/Makassar' });
      expect(seen.map((m) => [m.type, m.data])).toEqual([
        ['custom', undefined],
        ['custom', 'timeZone'],
      ]);
    } finally {
      await app.close();
    }
  });
});
