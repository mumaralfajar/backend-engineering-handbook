import {
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
  type DynamicModule,
  type InjectionToken,
  type ModuleMetadata,
} from '@nestjs/common';

export const QUOTA_CONFIG_TOKEN = Symbol('QUOTA_CONFIG_TOKEN');

export interface QuotaOptions {
  tierName: string;
  maxMonthlyBookings: number;
}

export interface QuotaAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  inject?: InjectionToken[];
  useFactory: (...args: any[]) => QuotaOptions | Promise<QuotaOptions>;
}

@Injectable()
export class TenantQuotaService {
  private readonly options: QuotaOptions;

  public constructor(@Inject(QUOTA_CONFIG_TOKEN) options: QuotaOptions) {
    this.options = options;
  }

  public describe(tenantSlug: string) {
    return {
      tenantSlug,
      tierName: this.options.tierName,
      maxMonthlyBookings: this.options.maxMonthlyBookings,
    };
  }
}

@Controller('api/v1/quota')
export class TenantQuotaController {
  private readonly quotaService: TenantQuotaService;

  public constructor(quotaService: TenantQuotaService) {
    this.quotaService = quotaService;
  }

  @Get()
  public getQuota(@Query('tenant') tenant = 'salon-melati') {
    return this.quotaService.describe(tenant);
  }
}

@Module({})
export class TenantQuotaModule {
  public static forRoot(options: QuotaOptions): DynamicModule {
    return {
      module: TenantQuotaModule,
      controllers: [TenantQuotaController],
      providers: [
        { provide: QUOTA_CONFIG_TOKEN, useValue: options },
        TenantQuotaService,
      ],
      exports: [QUOTA_CONFIG_TOKEN, TenantQuotaService],
    };
  }

  public static forRootAsync(options: QuotaAsyncOptions): DynamicModule {
    return {
      module: TenantQuotaModule,
      imports: options.imports ?? [],
      controllers: [TenantQuotaController],
      providers: [
        {
          provide: QUOTA_CONFIG_TOKEN,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        TenantQuotaService,
      ],
      exports: [QUOTA_CONFIG_TOKEN, TenantQuotaService],
    };
  }
}
