import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { TenantContextService } from '../src/tenant-context.service.js';

describe('TenantOpsController & Multi-tenancy (Modul 50)', () => {
  let app: INestApplication;
  let service: TenantContextService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(TenantContextService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menjalankan AsyncLocalStorage + RLS local transaction dan menolak spoofed JWT tenant', async () => {
    const ok = await request(app.getHttpServer())
      .get('/tenants/rls-check')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-jwt-tenant', 'salon-melati');
    expect(ok.status).toBe(200);
    expect(ok.body.setConfigSql).toBe("SELECT set_config('app.tenant_id', 'id:salon-melati', true)");
    expect(ok.body.result).toEqual({ scopedTenantId: 'id:salon-melati' });

    const spoof = await request(app.getHttpServer())
      .get('/tenants/rls-check')
      .set('x-tenant-slug', 'salon-melati')
      .set('x-jwt-tenant', 'klinik-senja');
    expect(spoof.status).toBe(403);
  });

  it('menolak role BYPASSRLS dan membatasi noisy neighbor per tenant', async () => {
    await service.runInContext({ tenantId: 't-1', tenantSlug: 'kumis-rapi' }, async () => {
      expect(() =>
        service.runWithRlsTransaction(
          { dbRoleHasBypassRls: true, forceRowLevelSecurity: true, isLocal: true },
          (id) => id,
        ),
      ).toThrow(/BYPASSRLS/);
    });

    expect(service.consumeTenantQuota('promo-burst', 2).remaining).toBe(1);
    expect(service.consumeTenantQuota('promo-burst', 2).remaining).toBe(0);
    expect(() => service.consumeTenantQuota('promo-burst', 2)).toThrow(/Noisy neighbor/);
    expect(service.consumeTenantQuota('tenant-tenang', 2).remaining).toBe(1);
  });
});
