import { Module } from '@nestjs/common';
import { JOB_CLOCK, JobQueueService } from './job-queue.service.js';
import { JobsController } from './jobs.controller.js';

@Module({
  controllers: [JobsController],
  providers: [
    JobQueueService,
    {
      provide: JOB_CLOCK,
      useValue: () => new Date(),
    },
  ],
})
export class AppModule {}
