// File: antrerapi-pipeline/test/lifecycle.e2e.spec.ts
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LifecycleAppModule } from '../src/lifecycle/lifecycle.module.js';
import { traceGuard, traceMiddleware } from '../src/lifecycle/trace-components.js';
import { trace } from '../src/lifecycle/trace.js';

describe('Urutan request lifecycle', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [LifecycleAppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.use(traceMiddleware('app-use'));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    trace.length = 0;
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  const middleware = [
    'middleware:app-use',
    'middleware:global-module',
    'middleware:root-module',
    'middleware:feature-module',
  ];
  const guards = ['guard:global', 'guard:controller', 'guard:route'];
  const before = [
    'interceptor:global:before',
    'interceptor:controller:before',
    'interceptor:route:before',
  ];

  it('menjalankan middleware, guard, interceptor, pipe, handler, lalu interceptor terbalik', async () => {
    await get('/lifecycle/a?q=b').expect(200);

    const pipes = trace.filter((entry) => entry.startsWith('pipe:'));
    expect(trace).toEqual([
      ...middleware,
      ...guards,
      ...before,
      ...pipes,
      'handler',
      'interceptor:route:after',
      'interceptor:controller:after',
      'interceptor:global:after',
    ]);
  });

  it('menjalankan pipe global, controller, route, lalu pipe parameter untuk tiap argumen', async () => {
    await get('/lifecycle/a?q=b').expect(200);

    const pipesFor = (type: string) =>
      trace.filter((entry) => entry.startsWith('pipe:') && entry.endsWith(`:${type}`));
    expect(pipesFor('param')).toEqual([
      'pipe:global:param',
      'pipe:controller:param',
      'pipe:route:param',
      'pipe:param-id:param',
    ]);
    // Dua @Query: ?q (dengan pipe parameter) dan ?boom (tanpa pipe parameter).
    expect(pipesFor('query').filter((e) => e.startsWith('pipe:global'))).toHaveLength(2);
    expect(pipesFor('query')).toContain('pipe:param-q:query');
  });

  it('merekam urutan per tingkat selama semua pipe sinkron', async () => {
    await get('/lifecycle/a?q=b').expect(200);

    expect(trace.filter((entry) => entry.startsWith('pipe:'))).toEqual([
      'pipe:global:query',
      'pipe:global:query',
      'pipe:global:param',
      'pipe:controller:query',
      'pipe:controller:query',
      'pipe:controller:param',
      'pipe:route:query',
      'pipe:route:query',
      'pipe:route:param',
      'pipe:param-q:query',
      'pipe:param-id:param',
    ]);
  });

  it('guard yang melempar menghentikan interceptor, pipe, dan handler', async () => {
    const res = await get('/lifecycle/a?q=b').set('x-fail-at', 'guard:controller').expect(400);

    expect(trace).toEqual([...middleware, 'guard:global', 'guard:controller', 'filter:route']);
    expect(res.body).toEqual({ filter: 'route' });
  });

  it('pipe yang melempar melewati handler, terlihat di interceptor, lalu ke filter route', async () => {
    await get('/lifecycle/fail-param-id?q=b').expect(400);

    expect(trace).not.toContain('handler');
    expect(trace.slice(-4)).toEqual([
      'interceptor:route:error',
      'interceptor:controller:error',
      'interceptor:global:error',
      'filter:route',
    ]);
  });

  it('exception handler mengikuti jalur balik yang sama', async () => {
    await get('/lifecycle/a?q=b&boom=1').expect(500);

    expect(trace.slice(-5)).toEqual([
      'handler',
      'interceptor:route:error',
      'interceptor:controller:error',
      'interceptor:global:error',
      'filter:route',
    ]);
  });

  it('interceptor yang gagal sebelum handle() menghentikan sisa pipeline', async () => {
    await get('/lifecycle/a?q=b').set('x-fail-at', 'interceptor:controller:before').expect(400);

    expect(trace.slice(-4)).toEqual([
      'interceptor:global:before',
      'interceptor:controller:before',
      'interceptor:global:error',
      'filter:route',
    ]);
  });

  it('exception dari middleware hanya ditangani filter global', async () => {
    const res = await get('/lifecycle/a?q=b')
      .set('x-fail-at', 'middleware:root-module')
      .expect(400);

    expect(res.body).toEqual({ filter: 'global' });
    expect(trace).not.toContain('guard:global');
  });

  it('route yang tidak ada tetap melewati middleware tetapi tidak melewati guard', async () => {
    await get('/tidak-ada').expect(404);

    expect(trace).toEqual([...middleware, 'filter:global']);
  });
});

describe('Guard global dari APP_GUARD dan useGlobalGuards', () => {
  it('menjalankan guard dari APP_GUARD sebelum guard dari useGlobalGuards', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [LifecycleAppModule],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalGuards(traceGuard('use-global-guards'));
    await app.init();
    trace.length = 0;

    try {
      await request(app.getHttpServer()).get('/lifecycle/a?q=b').expect(200);
      expect(trace.filter((entry) => entry.startsWith('guard:'))).toEqual([
        'guard:global',
        'guard:use-global-guards',
        'guard:controller',
        'guard:route',
      ]);
    } finally {
      await app.close();
    }
  });
});
