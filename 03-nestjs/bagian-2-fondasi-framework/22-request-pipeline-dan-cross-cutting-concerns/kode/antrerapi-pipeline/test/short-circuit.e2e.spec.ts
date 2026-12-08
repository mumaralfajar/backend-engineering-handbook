// File: antrerapi-pipeline/test/short-circuit.e2e.spec.ts
import 'reflect-metadata';
import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tracePipe } from '../src/lifecycle/trace-components.js';
import { trace } from '../src/lifecycle/trace.js';

@Controller('cached')
@UseInterceptors({ intercept: () => of({ source: 'cache' }) })
class CachedController {
  @Get()
  read(@Query('q', tracePipe('param-q')) q: string) {
    trace.push('handler');
    return { source: q };
  }
}

describe('Interceptor yang tidak memanggil next.handle()', () => {
  it('melewati pipe dan handler sekaligus', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CachedController],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    trace.length = 0;

    try {
      const res = await request(app.getHttpServer()).get('/cached?q=db').expect(200);

      expect(res.body).toEqual({ source: 'cache' });
      expect(trace).toEqual([]);
    } finally {
      await app.close();
    }
  });
});
