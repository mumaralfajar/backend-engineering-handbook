// File: antrerapi-pipeline/src/tenancy/tenant-resolution.middleware.ts
import {
  BadRequestException,
  Inject,
  Injectable,
  type NestMiddleware,
  NotFoundException,
} from '@nestjs/common';
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';
import { PinoLogger } from 'nestjs-pino';
import { requestStorage } from '../context/request-context.js';
import { type Tenant, TenantDirectory } from './tenant-directory.js';

export type TenantRequest = IncomingMessage & { tenant?: Tenant };

const BASE_DOMAIN = '.antrerapi.test';

export function resolveTenantSlug(headers: IncomingHttpHeaders): string {
  const fromHeader = headers['x-tenant'];
  // Titik di akhir host (bentuk FQDN) menunjuk host yang sama, jadi dibuang dulu.
  const host = headers.host?.split(':')[0]?.toLowerCase().replace(/\.+$/, '');
  const fromHost = host?.endsWith(BASE_DOMAIN)
    ? host.slice(0, -BASE_DOMAIN.length)
    : undefined;

  if (typeof fromHeader === 'string' && fromHost && fromHeader !== fromHost) {
    throw new BadRequestException('Header X-Tenant tidak cocok dengan subdomain.');
  }
  const slug = fromHost ?? fromHeader;
  if (typeof slug !== 'string' || slug === '') {
    throw new BadRequestException('Tenant wajib dikirim lewat subdomain atau X-Tenant.');
  }
  return slug;
}

@Injectable()
export class TenantResolutionMiddleware implements NestMiddleware {
  private readonly directory: TenantDirectory;
  private readonly logger: PinoLogger;

  constructor(
    @Inject(TenantDirectory) directory: TenantDirectory,
    @Inject(PinoLogger) logger: PinoLogger,
  ) {
    this.directory = directory;
    this.logger = logger;
  }

  use(req: TenantRequest, _res: ServerResponse, next: () => void): void {
    const tenant = this.directory.find(resolveTenantSlug(req.headers));
    if (!tenant) {
      throw new NotFoundException('Tenant tidak dikenal.');
    }

    req.tenant = tenant;
    const store = requestStorage.getStore();
    if (store) {
      store.tenant = tenant;
    }
    this.logger.assign({ tenant: tenant.slug });
    next();
  }
}
