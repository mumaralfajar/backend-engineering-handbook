// File: antrerapi-config/src/pricing/pricing.service.ts
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';
import { bookingConfig } from '../config/booking.config.js';
import type { ValidatedEnv } from '../config/env.schema.js';
import { securityConfig } from '../config/security.config.js';

export const CLOCK_TOKEN = Symbol('CLOCK_TOKEN');

export interface Clock {
  now(): Date;
}

const TENANT_TIMEZONES: Readonly<Record<string, string>> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

export interface PricingQuoteDto {
  tenantSlug: string;
  timeZone: string;
  basePriceIdr: string;
  feeIdr: string;
  totalPriceIdr: string;
  quotedAtUtc: string;
}

export interface SafeConfigSummaryDto {
  environment: string;
  defaultTenantSlug: string;
  port: number;
  platformFeePct: string;
  minBookingIdr: string;
  publicOrigin: string;
  webhookSecretConfigured: boolean;
}

@Injectable()
export class PricingService {
  private readonly booking: ConfigType<typeof bookingConfig>;
  private readonly security: ConfigType<typeof securityConfig>;
  private readonly configService: ConfigService<ValidatedEnv, true>;
  private readonly clock: Clock;

  public constructor(
    @Inject(bookingConfig.KEY) booking: ConfigType<typeof bookingConfig>,
    @Inject(securityConfig.KEY) security: ConfigType<typeof securityConfig>,
    configService: ConfigService<ValidatedEnv, true>,
    @Inject(CLOCK_TOKEN) clock: Clock,
  ) {
    this.booking = booking;
    this.security = security;
    this.configService = configService;
    this.clock = clock;
  }

  public getSafeSummary(): SafeConfigSummaryDto {
    const port = this.configService.get('PORT', { infer: true });
    return {
      environment: this.booking.environment,
      defaultTenantSlug: this.booking.defaultTenantSlug,
      port,
      platformFeePct: this.booking.platformFeePct.toString(),
      minBookingIdr: this.booking.minBookingIdr.toString(),
      publicOrigin: this.security.publicOrigin,
      webhookSecretConfigured: this.security.webhookSecret.length >= 16,
    };
  }

  public calculateQuote(
    tenantSlug: string,
    basePriceIdr: bigint,
  ): PricingQuoteDto {
    const timeZone = TENANT_TIMEZONES[tenantSlug];
    if (!timeZone) {
      throw new BadRequestException(`Tenant tidak dikenali: ${tenantSlug}`);
    }
    if (basePriceIdr < this.booking.minBookingIdr) {
      throw new BadRequestException(
        `Nominal minimal booking adalah ${this.booking.minBookingIdr.toString()} IDR.`,
      );
    }

    const feeIdr = (basePriceIdr * this.booking.platformFeePct) / 100n;
    const totalPriceIdr = basePriceIdr + feeIdr;

    return {
      tenantSlug,
      timeZone,
      basePriceIdr: basePriceIdr.toString(),
      feeIdr: feeIdr.toString(),
      totalPriceIdr: totalPriceIdr.toString(),
      quotedAtUtc: this.clock.now().toISOString(),
    };
  }
}
