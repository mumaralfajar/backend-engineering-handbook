// File: latihan-1/src/tenant-info.controller.ts
import {
  Controller,
  createParamDecorator,
  type ExecutionContext,
  Get,
  InternalServerErrorException,
} from '@nestjs/common';

export interface Tenant {
  slug: string;
  timeZone: 'Asia/Jakarta' | 'Asia/Makassar';
}

// Argumen decorator (data) memilih satu property; tanpa argumen mengembalikan object utuh.
export const CurrentTenant = createParamDecorator(
  (key: keyof Tenant | undefined, context: ExecutionContext) => {
    const { tenant } = context.switchToHttp().getRequest<{ tenant?: Tenant }>();
    if (!tenant) {
      throw new InternalServerErrorException('Middleware tenant belum dipasang.');
    }
    return key ? tenant[key] : tenant;
  },
);

@Controller('tenant')
export class TenantInfoController {
  @Get()
  whole(@CurrentTenant() tenant: Tenant): Tenant {
    return tenant;
  }

  @Get('time-zone')
  timeZone(@CurrentTenant('timeZone') timeZone: Tenant['timeZone']) {
    return { timeZone };
  }
}
