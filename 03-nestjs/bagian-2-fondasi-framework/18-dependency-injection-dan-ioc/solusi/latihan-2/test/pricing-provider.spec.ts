import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  PRICING_ALIAS_TOKEN,
  PRICING_ENGINE_TOKEN,
  PricingProviderModule,
  QuoteFacadeService,
} from '../src/pricing-provider.module.js';

describe('Latihan 2 — useFactory + useExisting', () => {
  it('menghitung harga bigint dan memastikan token alias menunjuk instans identik', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PricingProviderModule],
    }).compile();

    const facade = moduleRef.get(QuoteFacadeService);
    expect(facade.sharesExactInstance()).toBe(true);
    expect(moduleRef.get(PRICING_ENGINE_TOKEN)).toBe(
      moduleRef.get(PRICING_ALIAS_TOKEN),
    );
    expect(facade.quote('salon-melati', 200000n)).toEqual({
      tenantSlug: 'salon-melati',
      originalPriceIdr: '200000',
      finalPriceIdr: '180000',
    });

    await moduleRef.close();
  });
});
