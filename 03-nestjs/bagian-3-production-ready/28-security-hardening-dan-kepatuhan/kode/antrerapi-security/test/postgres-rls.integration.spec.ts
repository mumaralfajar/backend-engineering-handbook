import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgRlsRepository } from '../src/pg-rls.repository.js';

const databaseUrl = process.env.DATABASE_URL;
const currentDir = dirname(fileURLToPath(import.meta.url));

describe.runIf(Boolean(databaseUrl))('Modul 28 · PostgreSQL RLS & Append-Only Audit Integration', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let repo: PgRlsRepository;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    const setupSql = readFileSync(resolve(currentDir, '../sql/rls-setup.sql'), 'utf8');
    await adminPool.query(setupSql);

    await adminPool.query('TRUNCATE TABLE booking, audit_entry');
    await adminPool.query(
      "INSERT INTO booking (id, tenant_id, customer_name, status) VALUES ('bkg-m1', 'salon-melati', 'Siti', 'CONFIRMED'), ('bkg-b1', 'barber-jaya', 'Budi', 'CONFIRMED')",
    );

    const parsed = new URL(databaseUrl!);
    parsed.username = 'antrerapi_app';
    parsed.password = 'antrerapi_app_dev';
    // max: 1 membuktikan koneksi pool yang sama persis aman dipakai ulang antar-tenant dengan SET LOCAL.
    appPool = new Pool({ connectionString: parsed.toString(), max: 1 });
    repo = new PgRlsRepository(appPool);
  });

  afterAll(async () => {
    await appPool?.end();
    await adminPool?.end();
  });

  it('mengisolasi tenant lewat SET LOCAL pada koneksi pool yang dipakai ulang', async () => {
    const melatiRows = await repo.listBookingsForTenant('salon-melati');
    expect(melatiRows.map((r) => r.id)).toEqual(['bkg-m1']);

    const barberRows = await repo.listBookingsForTenant('barber-jaya');
    expect(barberRows.map((r) => r.id)).toEqual(['bkg-b1']);

    const noContextRows = await repo.listBookingsWithoutTenantContext();
    expect(noContextRows).toEqual([]);
  });

  it('menegakkan audit_entry append-only (INSERT boleh, UPDATE/DELETE ditolak 42501)', async () => {
    await repo.appendAuditEntry('aud-1', 'salon-melati', 'usr-rina', 'SERVICE_PRICE_UPDATED');

    await expect(
      appPool.query("UPDATE audit_entry SET action = 'FORGED' WHERE id = 'aud-1'"),
    ).rejects.toMatchObject({ code: '42501' });

    await expect(
      appPool.query("DELETE FROM audit_entry WHERE id = 'aud-1'"),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
