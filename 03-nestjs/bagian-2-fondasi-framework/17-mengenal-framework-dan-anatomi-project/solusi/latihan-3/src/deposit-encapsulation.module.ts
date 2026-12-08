import { Controller, Get, Injectable, Module, NotFoundException, Query } from '@nestjs/common';

export interface CatalogServiceItem {
  readonly id: string;
  readonly priceIdr: bigint;
  readonly depositPercent: number;
}

@Injectable()
export class CatalogService {
  private readonly rows: readonly CatalogServiceItem[] = [
    { id: 'srv-cuci-spa', priceIdr: 185_000n, depositPercent: 30 },
    { id: 'srv-kilat', priceIdr: 40_000n, depositPercent: 100 },
  ];

  findById(id: string): CatalogServiceItem | undefined {
    return this.rows.find((item) => item.id === id);
  }
}

@Module({
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}

@Injectable()
export class DepositService {
  private readonly catalogService: CatalogService;

  constructor(catalogService: CatalogService) {
    this.catalogService = catalogService;
  }

  previewDeposit(serviceId: string): {
    readonly serviceId: string;
    readonly priceIdr: string;
    readonly depositPercent: number;
    readonly depositIdr: string;
  } {
    const item = this.catalogService.findById(serviceId);
    if (!item) {
      throw new NotFoundException(`Layanan '${serviceId}' tidak ditemukan.`);
    }
    const pct = BigInt(item.depositPercent);
    const rounded = ((item.priceIdr * pct + 99_999n) / 100_000n) * 1_000n;
    const deposit = rounded > item.priceIdr ? item.priceIdr : rounded;
    return {
      serviceId: item.id,
      priceIdr: item.priceIdr.toString(),
      depositPercent: item.depositPercent,
      depositIdr: deposit.toString(),
    };
  }
}

@Controller('api/v1/deposits')
export class DepositController {
  private readonly depositService: DepositService;

  constructor(depositService: DepositService) {
    this.depositService = depositService;
  }

  @Get('preview')
  preview(@Query('serviceId') serviceId: string) {
    return this.depositService.previewDeposit(serviceId);
  }
}

@Module({
  imports: [CatalogModule],
  controllers: [DepositController],
  providers: [DepositService],
})
export class DepositModule {}
