import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AvailabilityService, SLOT_LOADER } from '../src/availability.service.js';
import { CACHE_CLOCK, InMemoryTtlCacheStore } from '../src/cache.store.js';

describe('Modul 30 · Caching Multi-Tenant & Single-Flight (AntreRapi)', () => {
  let app: INestApplication;
  let cacheStore: InMemoryTtlCacheStore;
  let availabilityService: AvailabilityService;
  let fakeNowMs = Date.parse('2026-12-10T08:00:00.000Z');
  const loaderSpy = vi.fn(async (tenantId: string) => {
    await new Promise((r) => setTimeout(r, 15));
    return tenantId === 'barber-jaya' ? ['09:00', '10:00'] : ['10:00', '11:00', '13:00'];
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CACHE_CLOCK)
      .useValue(() => new Date(fakeNowMs))
      .overrideProvider(SLOT_LOADER)
      .useValue(loaderSpy)
      .compile();

    app = moduleRef.createNestApplication();
    cacheStore = moduleRef.get(InMemoryTtlCacheStore);
    availabilityService = moduleRef.get(AvailabilityService);
    await app.init();
  });

  beforeEach(() => {
    cacheStore.resetStatsAndData();
    availabilityService.clearBookings();
    loaderSpy.mockClear();
    fakeNowMs = Date.parse('2026-12-10T08:00:00.000Z');
  });

  afterAll(async () => {
    await app.close();
  });

  it('cache miss -> hit, isolasi antar-tenant, dan mengembalikan 304 untuk ETag cocok', async () => {
    const first = await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'salon-melati');
    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(first.body.slots).toEqual(['10:00', '11:00', '13:00']);
    const etag = first.headers.etag;

    const second = await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'salon-melati');
    expect(second.status).toBe(200);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(loaderSpy).toHaveBeenCalledTimes(1);

    // Tenant lain tidak pernah tertukar kuncinya
    const otherTenant = await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'barber-jaya');
    expect(otherTenant.status).toBe(200);
    expect(otherTenant.headers['x-cache']).toBe('MISS');
    expect(otherTenant.body.slots).toEqual(['09:00', '10:00']);

    // Conditional request ETag -> 304
    const notModified = await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'salon-melati')
      .set('If-None-Match', etag);
    expect(notModified.status).toBe(304);
  });

  it('menginvalidasi cache tanggal terkait saat booking baru dibuat', async () => {
    await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'salon-melati');

    const booked = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('x-tenant-slug', 'salon-melati')
      .send({ date: '2026-12-10', slot: '10:00' });
    expect(booked.status).toBe(201);
    expect(booked.body.invalidatedCount).toBe(1);

    const afterInvalidation = await request(app.getHttpServer())
      .get('/v1/availability?date=2026-12-10&serviceId=svc-potong')
      .set('x-tenant-slug', 'salon-melati');
    expect(afterInvalidation.headers['x-cache']).toBe('MISS');
    expect(afterInvalidation.body.slots).toEqual(['11:00', '13:00']);
  });

  it('single-flight menggabungkan 20 request paralel menjadi 1 pemanggilan loader', async () => {
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app.getHttpServer())
          .get('/v1/availability?date=2026-12-11&serviceId=svc-potong')
          .set('x-tenant-slug', 'salon-melati'),
      ),
    );

    for (const res of responses) {
      expect(res.status).toBe(200);
    }
    expect(loaderSpy).toHaveBeenCalledTimes(1);
  });
});
