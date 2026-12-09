// File: antrerapi-data/src/common/clock.ts
import { Global, Injectable, Module } from '@nestjs/common';

/** Satu-satunya pintu untuk membaca "sekarang", agar test bisa menggantinya. */
export abstract class Clock {
  public abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  public override now(): Date {
    return new Date();
  }
}

@Global()
@Module({
  providers: [{ provide: Clock, useClass: SystemClock }],
  exports: [Clock],
})
export class ClockModule {}
