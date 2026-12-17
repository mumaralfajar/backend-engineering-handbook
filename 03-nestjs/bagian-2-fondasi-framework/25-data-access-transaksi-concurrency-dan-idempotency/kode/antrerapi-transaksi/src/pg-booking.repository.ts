import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { Pool } from 'pg';
import type { BookingRecord, CreateBookingInput } from './booking-transaction.service.js';

export class PgBookingRepository {
  constructor(private readonly pool: Pool) {}

  async createBooking(
    idempotencyKey: string,
    input: CreateBookingInput,
  ): Promise<{ readonly replayed: boolean; readonly booking: BookingRecord }> {
    const slotKey = `${input.tenantSlug}:${input.staffId}:${input.slotIso}`;
    const payloadHash = createHash('sha256')
      .update(`${slotKey}:${input.customerName}`)
      .digest('hex');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Advisory lock per transaksi pada slotKey mencegah race condition double-booking bahkan sebelum baris ada.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [slotKey]);

      const idemRes = await client.query<{ payload_hash: string; booking_id: string }>(
        'SELECT payload_hash, booking_id FROM idempotency_record WHERE idempotency_key = $1',
        [idempotencyKey],
      );
      if (idemRes.rowCount && idemRes.rowCount > 0) {
        const existingIdem = idemRes.rows[0];
        if (existingIdem.payload_hash !== payloadHash) {
          throw new ConflictException({
            type: 'https://antrerapi.test/errors/idempotency-conflict',
            title: 'Idempotency Conflict',
            status: 409,
            detail: 'Idempotency-Key sudah digunakan dengan payload berbeda.',
          });
        }
        const slotRow = await client.query<{ version: number; booked_by: string }>(
          'SELECT version, booked_by FROM booking_slot WHERE slot_key = $1',
          [slotKey],
        );
        await client.query('COMMIT');
        return {
          replayed: true,
          booking: {
            id: existingIdem.booking_id,
            tenantSlug: input.tenantSlug,
            staffId: input.staffId,
            slotIso: input.slotIso,
            customerName: slotRow.rows[0]?.booked_by ?? input.customerName,
            version: slotRow.rows[0]?.version ?? 2,
          },
        };
      }

      const existingSlot = await client.query<{ version: number; booked_by: string | null }>(
        'SELECT version, booked_by FROM booking_slot WHERE slot_key = $1 FOR UPDATE',
        [slotKey],
      );
      const currentVersion = existingSlot.rowCount && existingSlot.rowCount > 0 ? existingSlot.rows[0].version : 1;

      if (input.expectedSlotVersion !== undefined && input.expectedSlotVersion !== currentVersion) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/optimistic-conflict',
          title: 'Optimistic Locking Conflict',
          status: 409,
          detail: 'Versi slot telah berubah oleh transaksi lain.',
        });
      }

      if (existingSlot.rowCount && existingSlot.rowCount > 0 && existingSlot.rows[0].booked_by !== null) {
        throw new ConflictException({
          type: 'https://antrerapi.test/errors/double-booking',
          title: 'Slot Already Booked',
          status: 409,
          detail: `Slot ${input.slotIso} untuk ${input.staffId} sudah terisi.`,
        });
      }

      const nextVersion = currentVersion + 1;
      await client.query(
        `INSERT INTO booking_slot (slot_key, tenant_slug, staff_id, slot_iso, version, booked_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slot_key) DO UPDATE SET version = $5, booked_by = $6`,
        [slotKey, input.tenantSlug, input.staffId, input.slotIso, nextVersion, input.customerName],
      );

      const bookingId = `BK-${slotKey}`;
      await client.query(
        'INSERT INTO idempotency_record (idempotency_key, payload_hash, booking_id) VALUES ($1, $2, $3)',
        [idempotencyKey, payloadHash, bookingId],
      );

      await client.query('COMMIT');
      return {
        replayed: false,
        booking: {
          id: bookingId,
          tenantSlug: input.tenantSlug,
          staffId: input.staffId,
          slotIso: input.slotIso,
          customerName: input.customerName,
          version: nextVersion,
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
