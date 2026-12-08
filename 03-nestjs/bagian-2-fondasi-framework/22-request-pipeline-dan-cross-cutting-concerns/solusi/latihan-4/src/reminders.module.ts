// File: latihan-4/src/reminders.module.ts
import {
  Controller,
  HttpCode,
  Inject,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Param,
  Post,
} from '@nestjs/common';
import { openCorrelation } from './correlation.js';
import { ReminderQueue, SEND_REMINDER, type SendReminder } from './reminder-queue.js';

@Controller('bookings')
export class RemindersController {
  private readonly queue: ReminderQueue;

  constructor(@Inject(ReminderQueue) queue: ReminderQueue) {
    this.queue = queue;
  }

  @Post(':id/reminders')
  @HttpCode(202)
  schedule(@Param('id') id: string): void {
    this.queue.enqueue(id);
  }
}

// Pengirim tiruan: tidak memanggil jaringan.
const fakeSend: SendReminder = async () => {};

@Module({
  controllers: [RemindersController],
  providers: [ReminderQueue, { provide: SEND_REMINDER, useValue: fakeSend }],
})
export class RemindersModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(openCorrelation).forRoutes('/{*splat}');
  }
}
