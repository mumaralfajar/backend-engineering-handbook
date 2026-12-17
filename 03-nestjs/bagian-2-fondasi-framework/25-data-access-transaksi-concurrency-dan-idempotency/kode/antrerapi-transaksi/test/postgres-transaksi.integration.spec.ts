import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConflictException } from '@nestjs/common';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PgBookingRepository } from '../src/pg-booking.repository.js';

const databaseUrl = process.env.DATABASE_URL;
const currentDir = dirname(fileURLToPath(import.meta.url));

describe.runIf(Boolean(databaseUrl))('Modul 25 · PostgreSQL Transaksi, Locking & Idempotency', () => {
  let pool: Pool;
  let repo: PgBookingRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl, max: 10 });
    const sql = readFileSync(resolve(currentDir, '../sql/transaksi-setup.sql'), 'utf8');
    await pool.query(sql);
    repo = new PgBookingRepository(pool);
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE booking_slot, idempotency_record');
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('menangani 20 request paralel pada slot yang sama tanpa double-booking', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        repo.createBooking(`idem-par-${i}`, {
          tenantSlug: 'salon-melati',
          staffId: 'stf-sari',
          slotIso: '2026-12-20T10:00:00Z',
          customerName: `Pelanggan ${i}`,
        }),
      ),
    );
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(19);
  });

  it('menolak stale expectedSlotVersion dan menegakkan idempotency replay vs 409 conflict', async () => {
    await expect(
      repo.createBooking('idem-stale', {
        tenantSlug: 'salon-melati',
        staffId: 'stf-sari',
        slotIso: '2026-12-20T11:00:00Z',
        customerName: 'Budi',
        expectedSlotVersion: 99,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const first = await repo.createBooking('idem-1', {
      tenantSlug: 'salon-melati',
      staffId: 'stf-sari',
      slotIso: '2026-12-20T11:00:00Z',
      customerName: 'Budi',
      expectedSlotVersion: 1,
    });
    expect(first.replayed).toBe(false);

    const replay = await repo.createBooking('idem-1', {
      tenantSlug: 'salon-melati',
      staffId: 'stf-sari',
      slotIso: '2026-12-20T11:00:00Z',
      customerName: 'Budi',
    });
    expect(replay.replayed).toBe(true);
    expect(replay.booking.id).toBe(first.booking.id);

    await expect(
      repo.createBooking('idem-1', {
        tenantSlug: 'salon-melati',
        staffId: 'stf-sari',
        slotIso: '2026-12-20T11:00:00Z',
        customerName: 'Andi Berbeda',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
