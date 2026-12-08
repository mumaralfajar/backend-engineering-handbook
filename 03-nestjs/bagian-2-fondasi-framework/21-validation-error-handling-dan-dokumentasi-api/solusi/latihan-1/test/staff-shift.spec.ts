import 'reflect-metadata';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { StaffShiftController } from '../src/staff-shift.controller.js';

describe('Latihan 1 · StandardSchemaValidationPipe + Zod', () => {
  it('menolak endHour terbalik dan menerima input shift valid', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StaffShiftController],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe({ transform: true }));
    await app.init();

    try {
      const invalid = await request(app.getHttpServer())
        .post('/shifts')
        .send({
          tenant: 'salon-melati',
          staffCode: 'STF-001',
          startHour: 15,
          endHour: 12,
        });
      expect(invalid.status).toBe(400);

      const valid = await request(app.getHttpServer())
        .post('/shifts')
        .send({
          tenant: 'studio-senja',
          staffCode: 'STF-002',
          startHour: 9,
          endHour: 17,
        });
      expect(valid.status).toBe(201);
      expect(valid.body.tenant).toBe('studio-senja');
    } finally {
      await app.close();
    }
  });
});
