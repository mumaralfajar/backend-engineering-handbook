import { Body, Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { JobQueueService } from './job-queue.service.js';

const DepositHoldSchema = z.object({
  bookingId: z.string().min(1),
  delayMs: z.number().int().nonnegative().default(15 * 60 * 1000),
});

const ReminderSchema = z.object({
  bookingId: z.string().min(1),
  delayMs: z.number().int().nonnegative(),
  simulateFail: z.boolean().optional(),
  maxAttempts: z.number().int().positive().optional(),
});

@Controller('v1/jobs')
export class JobsController {
  constructor(@Inject(JobQueueService) private readonly queue: JobQueueService) {}

  @Post('deposit-hold')
  scheduleDepositHold(@Body() body: unknown) {
    const parsed = DepositHoldSchema.parse(body);
    return this.queue.enqueueDelayed({
      id: `hold:${parsed.bookingId}`,
      name: 'deposit.hold.expire',
      payload: { bookingId: parsed.bookingId },
      delayMs: parsed.delayMs,
    });
  }

  @Post('reminders')
  scheduleReminder(@Body() body: unknown) {
    const parsed = ReminderSchema.parse(body);
    return this.queue.enqueueDelayed({
      id: `reminder:${parsed.bookingId}`,
      name: 'booking.reminder',
      payload: { bookingId: parsed.bookingId, simulateFail: Boolean(parsed.simulateFail) },
      delayMs: parsed.delayMs,
      maxAttempts: parsed.maxAttempts ?? 3,
      baseDelayMs: 1000,
    });
  }

  @Delete(':id')
  cancel(@Param('id') id: string) {
    return { cancelled: this.queue.cancelJob(id) };
  }

  @Post('tick')
  tick() {
    return this.queue.tickDueJobs((job) => {
      if (job.payload.simulateFail === true) {
        throw new Error('Gateway WhatsApp timeout');
      }
    });
  }

  @Get('summary')
  summary() {
    return this.queue.getSummary();
  }
}
