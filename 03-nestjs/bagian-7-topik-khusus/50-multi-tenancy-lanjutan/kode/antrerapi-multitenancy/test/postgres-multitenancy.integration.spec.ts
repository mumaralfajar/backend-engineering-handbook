import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgMultiTenantRepository } from '../src/pg-multitenant.repository.js';
import { TenantContextService } from '../src/tenant-context.service.js';

const adminUrl = process.env.DATABASE_URL;

describe.runIf(Boolean(adminUrl))('Modul 50 · PostgreSQL RLS Multi-Tenancy Integration', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let tenantCtx: TenantContextService;
  let repo: PgMultiTenantRepository;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: adminUrl });
    const setupSql = readFileSync(join(process.cwd(), 'sql', 'multitenancy-rls.sql'), 'utf8');
    await adminPool.query(setupSql);
    await adminPool.query('TRUNCATE TABLE mt_bookings');

    const parsed = new URL(adminUrl!);
    parsed.username = 'antrerapi_mt_app';
    parsed.password = 'antrerapi_mt_dev';
    appPool = new Pool({ connectionString: parsed.toString() });

    tenantCtx = new TenantContextService();
    repo = new PgMultiTenantRepository(appPool, tenantCtx);
  });

  afterAll(async () => {
    await appPool.end();
    await adminPool.end();
  });

  it('mengisolasi baris antar-tenant memakai FORCE RLS dan set_config lokal di bawah AsyncLocalStorage', async () => {
    await Promise.all([
      tenantCtx.runInContext({ tenantId: 't-melati', tenantSlug: 'salon-melati' }, () =>
        repo.insertBooking('mt-001', 'Siti'),
      ),
      tenantCtx.runInContext({ tenantId: 't-senja', tenantSlug: 'klinik-senja' }, () =>
        repo.insertBooking('mt-002', 'Budi'),
      ),
    ]);

    const melatiRows = await tenantCtx.runInContext(
      { tenantId: 't-melati', tenantSlug: 'salon-melati' },
      () => repo.listBookings(),
    );
    const senjaRows = await tenantCtx.runInContext(
      { tenantId: 't-senja', tenantSlug: 'klinik-senja' },
      () => repo.listBookings(),
    );

    expect(melatiRows.map((r) => r.id)).toEqual(['mt-001']);
    expect(senjaRows.map((r) => r.id)).toEqual(['mt-002']);

    // Query tanpa app.tenant_id mengembalikan 0 baris karena policy NULLIF(current_setting(...), '').
    const empty = await appPool.query('SELECT id FROM mt_bookings');
    expect(empty.rowCount).toBe(0);
  });
});
