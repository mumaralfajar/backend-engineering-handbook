// File: antrerapi-pipeline/src/tenancy/current-tenant.decorator.ts
import {
  createParamDecorator,
  type ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import type { Tenant } from './tenant-directory.js';
import type { TenantRequest } from './tenant-resolution.middleware.js';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Tenant => {
    const request = context.switchToHttp().getRequest<TenantRequest>();
    if (!request.tenant) {
      // Kesalahan pemrograman: route ini lupa didaftarkan ke middleware tenant.
      throw new InternalServerErrorException('Middleware tenant belum dipasang.');
    }
    return request.tenant;
  },
);
