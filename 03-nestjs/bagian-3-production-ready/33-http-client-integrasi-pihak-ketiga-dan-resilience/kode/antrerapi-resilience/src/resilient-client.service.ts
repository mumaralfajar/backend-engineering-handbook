import { BadRequestException, HttpStatus, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';

export const HTTP_TRANSPORT = Symbol('HTTP_TRANSPORT');
export const RESILIENCE_CLOCK = Symbol('RESILIENCE_CLOCK');

export interface TransportResponse {
  status: number;
  body: Record<string, unknown>;
}

export type HttpTransportFn = (url: string, body: Record<string, unknown>) => Promise<TransportResponse>;

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

@Injectable()
export class ResilientClientService {
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAtMs = 0;
  private readonly failureThreshold = 3;
  private readonly cooldownMs = 30_000;

  constructor(
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransportFn,
    @Inject(RESILIENCE_CLOCK) private readonly clock: () => Date,
  ) {}

  getCircuitState(): CircuitState {
    if (this.state === 'OPEN' && this.clock().getTime() - this.openedAtMs >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
    }
    return this.state;
  }

  async postWithResilience(url: string, payload: Record<string, unknown>, maxAttempts = 3): Promise<TransportResponse> {
    if (this.getCircuitState() === 'OPEN') {
      throw new ServiceUnavailableException({
        type: 'https://antrerapi.test/errors/circuit-open',
        title: 'Service Unavailable',
        status: HttpStatus.SERVICE_UNAVAILABLE,
        detail: 'Circuit breaker gateway sedang OPEN; request diputus cepat.',
      });
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const res = await this.transport(url, payload);
        if (res.status >= 200 && res.status < 300) {
          this.consecutiveFailures = 0;
          this.state = 'CLOSED';
          return res;
        }
        // Error 4xx tidak di-retry dan tidak membuka circuit breaker
        if (res.status >= 400 && res.status < 500) {
          throw new BadRequestException({
            type: 'https://antrerapi.test/errors/gateway-rejected',
            title: 'Bad Request',
            status: HttpStatus.BAD_REQUEST,
            detail: `Gateway menolak request (${res.status}); tidak di-retry.`,
          });
        }
        if (attempt === maxAttempts) {
          this.recordFailure();
          throw new ServiceUnavailableException({
            type: 'https://antrerapi.test/errors/gateway-unavailable',
            title: 'Service Unavailable',
            status: HttpStatus.SERVICE_UNAVAILABLE,
            detail: `Gateway gagal dengan status ${res.status} setelah ${maxAttempts} percobaan.`,
          });
        }
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if (err instanceof ServiceUnavailableException) throw err;
        if (attempt === maxAttempts) {
          this.recordFailure();
          throw new ServiceUnavailableException('Timeout atau error jaringan gateway.');
        }
      }
    }

    throw new ServiceUnavailableException('Percobaan habis.');
  }

  reset(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.openedAtMs = 0;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAtMs = this.clock().getTime();
    }
  }
}
