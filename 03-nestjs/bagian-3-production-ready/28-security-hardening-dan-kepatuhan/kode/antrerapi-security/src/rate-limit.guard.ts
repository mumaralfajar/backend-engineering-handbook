import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { RateLimiterService } from './rate-limiter.service.js';

interface HttpReq {
  headers: Record<string, string | string[] | undefined>;
}

interface HttpRes {
  setHeader(name: string, value: string): void;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(@Inject(RateLimiterService) private readonly limiter: RateLimiterService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<HttpReq>();
    const res = context.switchToHttp().getResponse<HttpRes>();

    const rawTenant = req.headers['x-tenant-slug'] ?? req.headers['x-tenant'] ?? 'anonymous';
    const tenantKey = Array.isArray(rawTenant) ? rawTenant[0] : rawTenant;

    const result = this.limiter.consume(tenantKey, 3, 60_000);
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new HttpException(
        {
          type: 'https://antrerapi.test/errors/rate-limit-exceeded',
          title: 'Too Many Requests',
          status: HttpStatus.TOO_MANY_REQUESTS,
          detail: `Batas request untuk tenant ${tenantKey} terlampaui.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
