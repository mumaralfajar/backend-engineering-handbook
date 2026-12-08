// File: latihan-2/src/response-time.interceptor.ts
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { type Observable, tap } from 'rxjs';

export const MONOTONIC_CLOCK = Symbol('MONOTONIC_CLOCK');

export interface MonotonicClock {
  nowMs(): number;
}

@Injectable()
export class ResponseTimeInterceptor implements NestInterceptor {
  private readonly clock: MonotonicClock;

  constructor(@Inject(MONOTONIC_CLOCK) clock: MonotonicClock) {
    this.clock = clock;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context
      .switchToHttp()
      .getResponse<{ setHeader(name: string, value: string): unknown }>();
    const startedAt = this.clock.nowMs();
    // Header dipasang sebelum response ditulis, baik handler sukses maupun gagal.
    const stamp = () => {
      const duration = Math.round(this.clock.nowMs() - startedAt);
      response.setHeader('Server-Timing', `app;dur=${duration}`);
    };

    return next.handle().pipe(tap({ next: stamp, error: stamp }));
  }
}
