// File: antrerapi-validation/src/bookings/booking.schemas.ts
import { z } from 'zod';

export const tenantSlugSchema = z.enum(['salon-melati', 'studio-senja']);

export const createBookingSchema = z
  .object({
    tenant: tenantSlugSchema,
    customerName: z.string().trim().min(2).max(80),
    serviceCode: z.string().trim().regex(/^[A-Z0-9-]{4,24}$/),
    startIso: z.iso.datetime({ offset: true }),
    endIso: z.iso.datetime({ offset: true }),
    priceIdr: z.string().regex(/^[1-9]\d{3,11}$/, 'Harga rupiah wajib digit bulat minimal 1000.'),
  })
  .refine(
    (data) => Date.parse(data.endIso) > Date.parse(data.startIso),
    {
      message: 'Waktu selesai slot wajib lebih akhir daripada waktu mulai.',
      path: ['endIso'],
    },
  );

export const listBookingsQuerySchema = z.object({
  tenant: tenantSlugSchema.optional(),
});

export const bookingIdParamSchema = z
  .string()
  .regex(/^BKG-\d{4}-\d{3}$/, 'Format ID booking wajib BKG-YYYY-NNN.');

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type TenantSlug = z.infer<typeof tenantSlugSchema>;

export const createBookingOpenApiSchema = z.toJSONSchema(createBookingSchema);
