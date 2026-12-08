// File: antrerapi-pipeline/src/http/handler-log.interceptor.ts
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { type Observable, tap } from 'rxjs';
import { CLOCK, type Clock } from '../bookings/clock.js';

@Injectable()
export class HandlerLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(HandlerLogInterceptor.name);
  private readonly clock: Clock;

  constructor(@Inject(CLOCK) clock: Clock) {
    this.clock = clock;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = `${context.getClass().name}.${context.getHandler().name}`;
    const startedAt = this.clock.monotonicMs();
    const done = (outcome: 'success' | 'error') => {
      const durationMs = Math.round(this.clock.monotonicMs() - startedAt);
      this.logger.log({ handler, outcome, durationMs }, 'handler selesai');
    };

    return next.handle().pipe(
      tap({
        next: () => done('success'),
        error: () => done('error'),
      }),
    );
  }
}
