import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgCapstoneBookingRepository } from '../src/pg-capstone.repository.js';

const adminUrl = process.env.DATABASE_URL;

describe.runIf(Boolean(adminUrl))('Capstone SaaS Booking · PostgreSQL RLS, Locking & Idempotency', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let repo: PgCapstoneBookingRepository;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: adminUrl });
    const sql = readFileSync(join(process.cwd(), 'sql', 'capstone-schema.sql'), 'utf8');
    await adminPool.query(sql);

    const parsed = new URL(adminUrl!);
    parsed.username = 'antrerapi_capstone_app';
    parsed.password = 'antrerapi_cap_dev';
    appPool = new Pool({ connectionString: parsed.toString() });
    repo = new PgCapstoneBookingRepository(appPool);
  });

  beforeEach(async () => {
    await adminPool.query('TRUNCATE TABLE capstone_bookings');
  });

  afterAll(async () => {
    await appPool.end();
    await adminPool.end();
  });

  it('mencegah double-booking pada 10 request konkuren dan mengisolasi tenant via RLS', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        repo.createBooking({
          tenantId: 'tenant-melati',
          serviceId: 'svc-potong',
          slotStartIso: '2026-12-20T03:00:00.000Z',
          customerName: `Customer ${idx}`,
          idempotencyKey: `key-${idx}`,
        }),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(9);

    const otherTenantRows = await repo.listByTenant('tenant-senja');
    expect(otherTenantRows).toHaveLength(0);
  });

  it('menolak idempotency key sama dengan payload berbeda (409) dan mendukung replay aman', async () => {
    const first = await repo.createBooking({
      tenantId: 'tenant-melati',
      serviceId: 'svc-spa',
      slotStartIso: '2026-12-21T05:00:00.000Z',
      customerName: 'Siti',
      idempotencyKey: 'idemp-001',
    });
    expect(first.replayed).toBe(false);

    const replay = await repo.createBooking({
      tenantId: 'tenant-melati',
      serviceId: 'svc-spa',
      slotStartIso: '2026-12-21T05:00:00.000Z',
      customerName: 'Siti',
      idempotencyKey: 'idemp-001',
    });
    expect(replay.replayed).toBe(true);
    expect(replay.booking.id).toBe(first.booking.id);

    await expect(
      repo.createBooking({
        tenantId: 'tenant-melati',
        serviceId: 'svc-spa',
        slotStartIso: '2026-12-21T05:00:00.000Z',
        customerName: 'Pengubah',
        idempotencyKey: 'idemp-001',
      }),
    ).rejects.toThrow(/Idempotency key sudah dipakai/);

    const cancelled = await repo.cancelBooking('tenant-melati', first.booking.id, 1);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.version).toBe(2);

    await expect(repo.cancelBooking('tenant-melati', first.booking.id, 1)).rejects.toThrow(/Versi booking/);
  });
});
