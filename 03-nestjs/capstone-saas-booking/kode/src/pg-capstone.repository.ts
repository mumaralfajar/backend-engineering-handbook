import { ConflictException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';

export interface CreatePgBookingInput {
  tenantId: string;
  serviceId: string;
  slotStartIso: string;
  customerName: string;
  idempotencyKey: string;
}

export interface PgCapstoneBookingRow {
  id: string;
  tenant_id: string;
  service_id: string;
  slot_start: string;
  customer_name: string;
  status: string;
  version: number;
  idempotency_key: string;
  payload_hash: string;
}

/**
 * Adapter PostgreSQL produksi untuk Capstone AntreRapi:
 * - Isolasi tenant via FORCE RLS + set_config('app.tenant_id', $1, true)
 * - Pencegahan double-booking via pg_advisory_xact_lock + UNIQUE constraint
 * - Idempotency key + deteksi konflik fingerprint payload (409 Conflict)
 * - Optimistic locking berbasis kolom version
 */
export class PgCapstoneBookingRepository {
  constructor(private readonly pool: Pool) {}

  private computeFingerprint(input: CreatePgBookingInput): string {
    const canonical = JSON.stringify({
      tenantId: input.tenantId,
      serviceId: input.serviceId,
      slotStartIso: input.slotStartIso,
      customerName: input.customerName,
    });
    return createHash('sha256').update(canonical).digest('hex');
  }

  async createBooking(input: CreatePgBookingInput): Promise<{ booking: PgCapstoneBookingRow; replayed: boolean }> {
    const fingerprint = this.computeFingerprint(input);
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [input.tenantId]);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `${input.tenantId}:${input.serviceId}:${input.slotStartIso}`,
      ]);

      const existingIdemp = await client.query<PgCapstoneBookingRow>(
        'SELECT * FROM capstone_bookings WHERE tenant_id = $1 AND idempotency_key = $2',
        [input.tenantId, input.idempotencyKey],
      );
      if (existingIdemp.rows[0]) {
        if (existingIdemp.rows[0].payload_hash !== fingerprint) {
          throw new ConflictException('Idempotency key sudah dipakai untuk payload berbeda.');
        }
        await client.query('COMMIT');
        return { booking: existingIdemp.rows[0], replayed: true };
      }

      const existingSlot = await client.query(
        'SELECT id FROM capstone_bookings WHERE tenant_id = $1 AND service_id = $2 AND slot_start = $3::timestamptz',
        [input.tenantId, input.serviceId, input.slotStartIso],
      );
      if (existingSlot.rowCount && existingSlot.rowCount > 0) {
        throw new ConflictException('Slot sudah dipesan oleh pelanggan lain.');
      }

      const id = `bkg_${randomUUID().slice(0, 8)}`;
      const inserted = await client.query<PgCapstoneBookingRow>(
        `INSERT INTO capstone_bookings
          (id, tenant_id, service_id, slot_start, customer_name, status, version, idempotency_key, payload_hash)
         VALUES ($1, $2, $3, $4::timestamptz, $5, 'CONFIRMED', 1, $6, $7)
         RETURNING *`,
        [id, input.tenantId, input.serviceId, input.slotStartIso, input.customerName, input.idempotencyKey, fingerprint],
      );

      await client.query('COMMIT');
      return { booking: inserted.rows[0]!, replayed: false };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async cancelBooking(tenantId: string, bookingId: string, expectedVersion: number): Promise<PgCapstoneBookingRow> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const updated = await client.query<PgCapstoneBookingRow>(
        `UPDATE capstone_bookings
         SET status = 'CANCELLED', version = version + 1
         WHERE id = $1 AND version = $2
         RETURNING *`,
        [bookingId, expectedVersion],
      );
      if (!updated.rows[0]) {
        throw new ConflictException('Versi booking sudah berubah atau booking tidak ditemukan.');
      }
      await client.query('COMMIT');
      return updated.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listByTenant(tenantId: string): Promise<PgCapstoneBookingRow[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      const res = await client.query<PgCapstoneBookingRow>('SELECT * FROM capstone_bookings ORDER BY created_at ASC');
      await client.query('COMMIT');
      return res.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
