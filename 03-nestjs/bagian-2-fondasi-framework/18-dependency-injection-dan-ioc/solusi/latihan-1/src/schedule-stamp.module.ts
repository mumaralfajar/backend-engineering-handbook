import { Inject, Injectable, Module } from '@nestjs/common';

export const CLOCK_TOKEN = Symbol('LATIHAN1_CLOCK_TOKEN');

export interface Clock {
  now(): Date;
}

@Injectable()
export class ScheduleStampService {
  private readonly clock: Clock;

  public constructor(@Inject(CLOCK_TOKEN) clock: Clock) {
    this.clock = clock;
  }

  public stampBooking(tenantSlug: string): string {
    return `${tenantSlug}|${this.clock.now().toISOString()}`;
  }
}

@Module({
  providers: [
    {
      provide: CLOCK_TOKEN,
      useValue: { now: () => new Date() } satisfies Clock,
    },
    ScheduleStampService,
  ],
  exports: [CLOCK_TOKEN, ScheduleStampService],
})
export class ScheduleStampModule {}
