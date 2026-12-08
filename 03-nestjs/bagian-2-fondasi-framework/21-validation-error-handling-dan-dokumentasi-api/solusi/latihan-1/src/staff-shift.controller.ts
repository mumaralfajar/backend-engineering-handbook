import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { z } from 'zod';

export const staffShiftSchema = z
  .object({
    tenant: z.enum(['salon-melati', 'studio-senja']),
    staffCode: z.string().regex(/^STF-\d{3}$/),
    startHour: z.number().int().min(7).max(20),
    endHour: z.number().int().min(8).max(22),
  })
  .refine((v) => v.endHour > v.startHour, {
    message: 'Jam selesai shift wajib lebih akhir daripada jam mulai.',
    path: ['endHour'],
  });

export const filterShiftQuerySchema = z.object({
  tenant: z.enum(['salon-melati', 'studio-senja']).optional(),
});

export type StaffShiftInput = z.infer<typeof staffShiftSchema>;
export type FilterShiftQuery = z.infer<typeof filterShiftQuerySchema>;

@Controller('shifts')
export class StaffShiftController {
  @Get()
  list(@Query({ schema: filterShiftQuerySchema }) query: FilterShiftQuery): {
    tenant: string | null;
  } {
    return { tenant: query.tenant ?? null };
  }

  @Post()
  assign(@Body({ schema: staffShiftSchema }) body: StaffShiftInput): StaffShiftInput {
    return body;
  }
}
