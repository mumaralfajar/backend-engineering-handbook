import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';

describe('Modul 45 · Kubernetes & Helm Validation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('memvalidasi pemisahan API & worker BullMQ, probe, resource limits, dan HPA', async () => {
    const okRes = await request(app.getHttpServer())
      .post('/v1/k8s/validate-helm')
      .send({
        apiDeployment: {
          replicas: 2,
          hasLivenessProbe: true,
          hasReadinessProbe: true,
          hasResourceLimits: true,
          runAsNonRoot: true,
          hpaMin: 2,
          hpaMax: 8,
        },
        workerDeployment: {
          separateFromApi: true,
          hasResourceLimits: true,
          runAsNonRoot: true,
        },
      })
      .expect(201);
    expect(okRes.body.valid).toBe(true);

    const badRes = await request(app.getHttpServer())
      .post('/v1/k8s/validate-helm')
      .send({
        apiDeployment: {
          replicas: 1,
          hasLivenessProbe: false,
          hasReadinessProbe: false,
          hasResourceLimits: false,
          runAsNonRoot: false,
          hpaMin: 1,
          hpaMax: 3,
        },
        workerDeployment: {
          separateFromApi: false,
          hasResourceLimits: false,
          runAsNonRoot: false,
        },
      })
      .expect(201);
    expect(badRes.body.valid).toBe(false);
    expect(badRes.body.errors.length).toBeGreaterThanOrEqual(4);
  });
});
