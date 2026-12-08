import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { BranchController } from '../src/branch.controller.js';

describe('Latihan 1 · BranchController', () => {
  it('memfilter query city dan menyetel header Location + status 201 pada POST', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [BranchController],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();

    try {
      const getRes = await request(app.getHttpServer()).get(
        '/tenants/salon-melati/branches?city=jakarta',
      );
      expect(getRes.status).toBe(200);
      expect(getRes.body).toHaveLength(1);
      expect(getRes.body[0].branchCode).toBe('jkt-kemang');

      const postRes = await request(app.getHttpServer())
        .post('/tenants/studio-senja/branches')
        .send({
          branchCode: 'dps-ubud',
          city: 'Gianyar',
          timeZone: 'Asia/Makassar',
        });

      expect(postRes.status).toBe(201);
      expect(postRes.headers['location']).toBe(
        '/tenants/studio-senja/branches/dps-ubud',
      );
      expect(postRes.headers['x-tenant-boundary']).toBe('strict');
      expect(postRes.body.timeZone).toBe('Asia/Makassar');
    } finally {
      await app.close();
    }
  });
});
