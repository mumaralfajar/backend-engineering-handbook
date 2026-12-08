import { Inject, Injectable, Module } from '@nestjs/common';
import { ConfigModule, type ConfigType, registerAs } from '@nestjs/config';

export interface TenantBillingValues {
  readonly monthlyFeeIdr: bigint;
  readonly graceDays: number;
}

export const tenantBillingConfig = registerAs(
  'tenantBilling',
  (): TenantBillingValues => ({
    monthlyFeeIdr: BigInt(process.env['TENANT_MONTHLY_FEE_IDR'] ?? '199000'),
    graceDays: Number(process.env['TENANT_GRACE_DAYS'] ?? '7'),
  }),
);

@Injectable()
export class BillingInvoiceService {
  private readonly cfg: ConfigType<typeof tenantBillingConfig>;

  public constructor(
    @Inject(tenantBillingConfig.KEY)
    cfg: ConfigType<typeof tenantBillingConfig>,
  ) {
    this.cfg = cfg;
  }

  public estimateAnnualFeeIdr(tenantSlug: string): {
    tenantSlug: string;
    annualFeeIdr: string;
    graceDays: number;
  } {
    return {
      tenantSlug,
      annualFeeIdr: (this.cfg.monthlyFeeIdr * 12n).toString(),
      graceDays: this.cfg.graceDays,
    };
  }
}

@Module({
  imports: [ConfigModule.forFeature(tenantBillingConfig)],
  providers: [BillingInvoiceService],
  exports: [BillingInvoiceService],
})
export class BillingNamespaceModule {}
