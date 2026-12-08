// File: antrerapi-config/src/pricing/config.controller.ts
import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import {
  PricingService,
  type PricingQuoteDto,
  type SafeConfigSummaryDto,
} from './pricing.service.js';

@Controller('api/v1/config')
export class ConfigController {
  private readonly pricingService: PricingService;

  public constructor(pricingService: PricingService) {
    this.pricingService = pricingService;
  }

  @Get('summary')
  public getSummary(): SafeConfigSummaryDto {
    return this.pricingService.getSafeSummary();
  }

  @Get('quote')
  public getQuote(
    @Query('tenant') tenant = 'salon-melati',
    @Query('basePriceIdr') basePriceRaw = '150000',
  ): PricingQuoteDto {
    let parsedPrice: bigint;
    try {
      parsedPrice = BigInt(basePriceRaw);
    } catch {
      throw new BadRequestException(
        'Parameter basePriceIdr wajib berupa bilangan bulat IDR.',
      );
    }
    return this.pricingService.calculateQuote(tenant, parsedPrice);
  }
}
