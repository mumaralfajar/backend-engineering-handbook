// File: antrerapi-data/src/booking/booking.dto.ts
import { z } from 'zod';
import { dateParam, positiveIntParam, uuidParam } from '../common/validation.js';
import { BookingStatus } from '../generated/prisma/enums.js';

export const bookingListQuerySchema = z
  .strictObject({
    limit: positiveIntParam(100).default(20),
    cursor: z.string().optional(),
    status: z.enum(BookingStatus).optional(),
    staffId: uuidParam.optional(),
    customerId: uuidParam.optional(),
    from: dateParam.optional(),
    to: dateParam.optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'from tidak boleh sesudah to.',
    path: ['from'],
  });

export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;

export interface BookingDto {
  id: string;
  code: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  priceIdr: string;
  staffName: string;
  serviceCode: string;
  customerName: string;
}

export interface BookingPageDto {
  data: BookingDto[];
  nextCursor: string | null;
}
