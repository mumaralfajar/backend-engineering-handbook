import { Inject, Injectable, Module } from '@nestjs/common';

export const DISCOUNT_RATE_TOKEN = Symbol('DISCOUNT_RATE_TOKEN');
export const PRICING_ENGINE_TOKEN = Symbol('PRICING_ENGINE_TOKEN');
export const PRICING_ALIAS_TOKEN = Symbol('PRICING_ALIAS_TOKEN');

export interface PricingResult {
  tenantSlug: string;
  originalPriceIdr: string;
  finalPriceIdr: string;
}

@Injectable()
export class PromoPricingService {
  private readonly discountPct: bigint;

  public constructor(discountPct: bigint) {
    this.discountPct = discountPct;
  }

  public compute(tenantSlug: string, basePriceIdr: bigint): PricingResult {
    const discount = (basePriceIdr * this.discountPct) / 100n;
    return {
      tenantSlug,
      originalPriceIdr: basePriceIdr.toString(),
      finalPriceIdr: (basePriceIdr - discount).toString(),
    };
  }
}

@Injectable()
export class QuoteFacadeService {
  private readonly primary: PromoPricingService;
  private readonly alias: PromoPricingService;

  public constructor(
    @Inject(PRICING_ENGINE_TOKEN) primary: PromoPricingService,
    @Inject(PRICING_ALIAS_TOKEN) alias: PromoPricingService,
  ) {
    this.primary = primary;
    this.alias = alias;
  }

  public sharesExactInstance(): boolean {
    return this.primary === this.alias;
  }

  public quote(tenantSlug: string, basePriceIdr: bigint): PricingResult {
    return this.primary.compute(tenantSlug, basePriceIdr);
  }
}

@Module({
  providers: [
    {
      provide: DISCOUNT_RATE_TOKEN,
      useValue: 10n,
    },
    {
      provide: PRICING_ENGINE_TOKEN,
      useFactory: (discountPct: bigint) => new PromoPricingService(discountPct),
      inject: [DISCOUNT_RATE_TOKEN],
    },
    {
      provide: PRICING_ALIAS_TOKEN,
      useExisting: PRICING_ENGINE_TOKEN,
    },
    QuoteFacadeService,
  ],
  exports: [PRICING_ENGINE_TOKEN, PRICING_ALIAS_TOKEN, QuoteFacadeService],
})
export class PricingProviderModule {}
