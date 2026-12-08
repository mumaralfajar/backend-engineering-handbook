// File: antrerapi-di/src/policy/policy.module.ts
import {
  BadRequestException,
  Inject,
  Injectable,
  Module,
  type DynamicModule,
} from '@nestjs/common';
import { NotifierModule } from '../notifier/notifier.module.js';
import {
  BOOKING_POLICY_TOKEN,
  CLOCK_TOKEN,
  type BookingPolicy,
  type Clock,
  type PolicyModuleAsyncOptions,
} from '../tokens.js';

const TENANT_TIMEZONES: Readonly<Record<string, string>> = {
  'salon-melati': 'Asia/Jakarta',
  'studio-senja': 'Asia/Makassar',
};

export interface BookingQuote {
  tenantSlug: string;
  timeZone: string;
  environmentLabel: string;
  basePriceIdr: string;
  feeIdr: string;
  totalPriceIdr: string;
  calculatedAtUtc: string;
}

@Injectable()
export class PolicyService {
  private readonly policy: BookingPolicy;
  private readonly clock: Clock;

  public constructor(
    @Inject(BOOKING_POLICY_TOKEN) policy: BookingPolicy,
    @Inject(CLOCK_TOKEN) clock: Clock,
  ) {
    this.policy = policy;
    this.clock = clock;
  }

  public calculateQuote(tenantSlug: string, basePriceIdr: bigint): BookingQuote {
    const timeZone = TENANT_TIMEZONES[tenantSlug];
    if (!timeZone) {
      throw new BadRequestException(`Tenant tidak dikenali: ${tenantSlug}`);
    }
    if (basePriceIdr < this.policy.minBookingIdr) {
      throw new BadRequestException(
        `Nominal minimal booking adalah ${this.policy.minBookingIdr.toString()} IDR.`,
      );
    }

    const feeIdr = (basePriceIdr * this.policy.platformFeePct) / 100n;
    const totalPriceIdr = basePriceIdr + feeIdr;

    return {
      tenantSlug,
      timeZone,
      environmentLabel: this.policy.environmentLabel,
      basePriceIdr: basePriceIdr.toString(),
      feeIdr: feeIdr.toString(),
      totalPriceIdr: totalPriceIdr.toString(),
      calculatedAtUtc: this.clock.now().toISOString(),
    };
  }
}

@Module({})
export class PolicyModule {
  public static forRoot(options: BookingPolicy): DynamicModule {
    return {
      module: PolicyModule,
      imports: [NotifierModule],
      providers: [
        {
          provide: BOOKING_POLICY_TOKEN,
          useValue: options,
        },
        PolicyService,
      ],
      exports: [BOOKING_POLICY_TOKEN, PolicyService],
    };
  }

  public static forRootAsync(options: PolicyModuleAsyncOptions): DynamicModule {
    return {
      module: PolicyModule,
      imports: [NotifierModule, ...(options.imports ?? [])],
      providers: [
        {
          provide: BOOKING_POLICY_TOKEN,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
        PolicyService,
      ],
      exports: [BOOKING_POLICY_TOKEN, PolicyService],
    };
  }
}
