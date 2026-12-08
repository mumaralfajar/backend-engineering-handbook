// File: latihan-3/test/maintenance.spec.ts
import 'reflect-metadata';
import { Controller, Get, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  AllowDuringMaintenance,
  MAINTENANCE_STATE,
  MaintenanceGuard,
  type MaintenanceState,
} from '../src/maintenance.guard.js';

@Controller('status')
@AllowDuringMaintenance(true)
class StatusController {
  @Get()
  read() {
    return { status: 'ok' };
  }

  @Post('reindex')
  @AllowDuringMaintenance(false)
  reindex() {
    return {};
  }
}

@Controller('bookings')
class BookingsController {
  @Get()
  list() {
    return [];
  }
}

describe('Latihan 3 · Guard dengan metadata', () => {
  it('menolak route biasa dengan 503 dan menghormati override metadata', async () => {
    const state: MaintenanceState = { active: false, retryAfterSeconds: 120 };
    const moduleRef = await Test.createTestingModule({
      controllers: [StatusController, BookingsController],
      providers: [
        { provide: MAINTENANCE_STATE, useValue: state },
        { provide: APP_GUARD, useClass: MaintenanceGuard },
      ],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    try {
      const server = app.getHttpServer();
      await request(server).get('/bookings').expect(200);

      state.active = true;
      const blocked = await request(server).get('/bookings').expect(503);
      expect(blocked.headers['retry-after']).toBe('120');
      await request(server).get('/status').expect(200);
      await request(server).post('/status/reindex').expect(503);
    } finally {
      await app.close();
    }
  });
});
