import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  BillingInvoiceService,
  BillingNamespaceModule,
  tenantBillingConfig,
} from '../src/billing-namespace.module.js';

describe('Latihan 2 — registerAs Namespace & ConfigType', () => {
  it('menyuntikkan bigint via token namespace dan mendukung override di test', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [BillingNamespaceModule],
    })
      .overrideProvider(tenantBillingConfig.KEY)
      .useValue({ monthlyFeeIdr: 250000n, graceDays: 14 })
      .compile();

    const svc = moduleRef.get(BillingInvoiceService);
    expect(svc.estimateAnnualFeeIdr('salon-melati')).toEqual({
      tenantSlug: 'salon-melati',
      annualFeeIdr: '3000000',
      graceDays: 14,
    });

    await moduleRef.close();
  });
});
