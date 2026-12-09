// File: antrerapi-data/src/booking/booking-cursor.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/** Posisi baris terakhir yang sudah dibaca: kolom urut ditambah tie-breaker unik. */
export interface BookingCursor {
  startsAt: Date;
  id: string;
}

const payloadSchema = z.strictObject({
  s: z.iso.datetime().refine((value) => value.startsWith('20')),
  i: z.uuid(),
});

export function encodeBookingCursor(cursor: BookingCursor): string {
  const payload = JSON.stringify({ s: cursor.startsAt.toISOString(), i: cursor.id });
  return Buffer.from(payload, 'utf8').toString('base64url');
}

export function decodeBookingCursor(raw: string): BookingCursor {
  // Cursor datang dari client, jadi diperiksa seketat input lain. Isinya bukan rahasia:
  // tenantId tidak ada di dalamnya dan selalu diambil dari path.
  if (/^[A-Za-z0-9_-]{1,200}$/.test(raw)) {
    try {
      const json: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
      const payload = payloadSchema.parse(json);
      return { startsAt: new Date(payload.s), id: payload.i };
    } catch {
      // Jatuh ke 400 di bawah.
    }
  }
  throw new BadRequestException('cursor tidak valid.');
}
