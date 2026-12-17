import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 43 · CI/CD & Supply Chain Gate', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('meluluskan rilis yang memenuhi coverage >= 70%, 0 CVE, SBOM, dan cosign digest', async () => {
    const passRes = await request(app.getHttpServer())
      .post('/v1/cicd/evaluate')
      .send({
        bookingCoveragePct: 78,
        billingCoveragePct: 74,
        criticalOrHighCves: 0,
        hasSbom: true,
        cosignSigned: true,
        imageRef: 'ghcr.io/antrerapi/api@sha256:abc123',
      })
      .expect(201);
    expect(passRes.body.passed).toBe(true);

    const failRes = await request(app.getHttpServer())
      .post('/v1/cicd/evaluate')
      .send({
        bookingCoveragePct: 62,
        billingCoveragePct: 75,
        criticalOrHighCves: 1,
        hasSbom: false,
        cosignSigned: false,
        imageRef: 'ghcr.io/antrerapi/api:latest',
      })
      .expect(201);
    expect(failRes.body.passed).toBe(false);
    expect(failRes.body.reasons.length).toBeGreaterThanOrEqual(4);
  });
});
