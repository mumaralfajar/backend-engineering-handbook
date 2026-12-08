// File: antrerapi-pipeline/src/bookings/booking.schemas.ts
import { z } from 'zod';

export const createBookingSchema = z.strictObject({
  customerName: z.string().trim().min(2).max(80),
  serviceCode: z.enum(['CUT-BASIC', 'CREAMBATH']),
  startsAt: z.iso.datetime({ offset: true }),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
