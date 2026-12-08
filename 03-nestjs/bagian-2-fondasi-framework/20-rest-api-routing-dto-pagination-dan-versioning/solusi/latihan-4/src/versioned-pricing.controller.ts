import { Controller, Get, Param, VERSION_NEUTRAL, Version } from '@nestjs/common';

@Controller('pricing')
export class VersionedPricingController {
  @Get('health')
  @Version(VERSION_NEUTRAL)
  health(): { ok: boolean } {
    return { ok: true };
  }

  @Get(':code')
  @Version('1')
  getV1(@Param('code') code: string): {
    code: string;
    priceIdr: string;
  } {
    return { code, priceIdr: '150000' };
  }

  @Get(':code')
  @Version('2')
  getV2(@Param('code') code: string): {
    code: string;
    pricing: { amountIdr: string; currency: 'IDR' };
  } {
    return {
      code,
      pricing: { amountIdr: '150000', currency: 'IDR' },
    };
  }
}
