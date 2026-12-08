// File: latihan-2/test/response-time.spec.ts
import 'reflect-metadata';
import {
  Controller,
  Get,
  NotFoundException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  MONOTONIC_CLOCK,
  ResponseTimeInterceptor,
} from '../src/response-time.interceptor.js';

@Controller('slots')
@UseInterceptors(ResponseTimeInterceptor)
class SlotsController {
  @Get('ok')
  ok() {
    return [];
  }

  @Get('missing')
  missing(): never {
    throw new NotFoundException();
  }

  @Get('forbidden')
  @UseGuards({ canActivate: () => false })
  forbidden() {
    return [];
  }
}

describe('Latihan 2 · Interceptor Server-Timing', () => {
  it('memberi header saat sukses dan gagal, tetapi tidak saat guard menolak', async () => {
    let now = 0;
    const moduleRef = await Test.createTestingModule({
      controllers: [SlotsController],
      // Setiap pembacaan jam maju 25 ms sehingga hasil test deterministik.
      providers: [{ provide: MONOTONIC_CLOCK, useValue: { nowMs: () => (now += 25) } }],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    try {
      const server = app.getHttpServer();
      const ok = await request(server).get('/slots/ok').expect(200);
      const missing = await request(server).get('/slots/missing').expect(404);
      const forbidden = await request(server).get('/slots/forbidden').expect(403);

      expect(ok.headers['server-timing']).toBe('app;dur=25');
      expect(missing.headers['server-timing']).toBe('app;dur=25');
      expect(forbidden.headers['server-timing']).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
