// File: antrerapi-anatomi/src/health/health.controller.ts
import { Controller, Get } from '@nestjs/common';

@Controller('api/v1/health')
export class HealthController {
  @Get()
  getStatus() {
    return {
      status: 'ok',
      product: 'AntreRapi',
      company: 'PT Antre Rapi Nusantara',
    };
  }
}
