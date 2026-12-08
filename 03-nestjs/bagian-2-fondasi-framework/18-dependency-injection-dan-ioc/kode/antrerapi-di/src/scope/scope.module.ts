// File: antrerapi-di/src/scope/scope.module.ts
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
  Scope,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NotifierModule } from '../notifier/notifier.module.js';
import { PolicyService, type BookingQuote } from '../policy/policy.module.js';
import {
  NOTIFIER_TOKEN,
  PORTAL_LABEL_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from '../tokens.js';

@Injectable()
export class SingletonCounterService {
  private hits = 0;

  public nextHit(): number {
    this.hits += 1;
    return this.hits;
  }
}

@Injectable({ scope: Scope.TRANSIENT })
export class TransientIdService {
  public readonly instanceId: string = randomUUID();
}

@Injectable({ scope: Scope.REQUEST })
export class RequestTraceService {
  public readonly requestTraceId: string = randomUUID();
  private readonly transientIdService: TransientIdService;

  public constructor(transientIdService: TransientIdService) {
    this.transientIdService = transientIdService;
  }

  public getServiceTransientId(): string {
    return this.transientIdService.instanceId;
  }
}

@Injectable()
export class LifecycleTrackerService implements OnModuleInit, OnModuleDestroy {
  private readonly events: string[] = [];

  public onModuleInit(): void {
    this.events.push('INIT');
  }

  public onModuleDestroy(): void {
    this.events.push('DESTROY');
  }

  public snapshot(): readonly string[] {
    return [...this.events];
  }
}

@Controller('api/v1/di')
export class DiController {
  private readonly policyService: PolicyService;
  private readonly notifier: Notifier;
  private readonly primaryAlias: Notifier;
  private readonly portalLabel: string;
  private readonly singletonCounter: SingletonCounterService;
  private readonly requestTrace: RequestTraceService;
  private readonly controllerTransient: TransientIdService;
  private readonly lifecycleTracker: LifecycleTrackerService;

  public constructor(
    policyService: PolicyService,
    @Inject(NOTIFIER_TOKEN) notifier: Notifier,
    @Inject(PRIMARY_NOTIFIER_ALIAS) primaryAlias: Notifier,
    @Inject(PORTAL_LABEL_TOKEN) portalLabel: string,
    singletonCounter: SingletonCounterService,
    requestTrace: RequestTraceService,
    controllerTransient: TransientIdService,
    lifecycleTracker: LifecycleTrackerService,
  ) {
    this.policyService = policyService;
    this.notifier = notifier;
    this.primaryAlias = primaryAlias;
    this.portalLabel = portalLabel;
    this.singletonCounter = singletonCounter;
    this.requestTrace = requestTrace;
    this.controllerTransient = controllerTransient;
    this.lifecycleTracker = lifecycleTracker;
  }

  @Get('policy')
  public getPolicyQuote(
    @Query('tenant') tenant = 'salon-melati',
    @Query('basePriceIdr') basePriceRaw = '150000',
  ): BookingQuote {
    let basePriceIdr: bigint;
    try {
      basePriceIdr = BigInt(basePriceRaw);
    } catch {
      throw new BadRequestException('Parameter basePriceIdr harus berupa bilangan bulat.');
    }
    return this.policyService.calculateQuote(tenant, basePriceIdr);
  }

  @Get('notify')
  public previewNotification(@Query('tenant') tenant = 'studio-senja') {
    const receipt = this.notifier.sendBookingNotice(
      tenant,
      'Antrean dikonfirmasi.',
    );
    return {
      portalLabel: this.portalLabel,
      channel: this.notifier.channel,
      sameInstanceAsAlias: this.notifier === this.primaryAlias,
      receipt,
    };
  }

  @Get('scopes')
  public inspectScopes() {
    return {
      singletonHits: this.singletonCounter.nextHit(),
      requestTraceId: this.requestTrace.requestTraceId,
      controllerTransientId: this.controllerTransient.instanceId,
      serviceTransientId: this.requestTrace.getServiceTransientId(),
      lifecycleEvents: this.lifecycleTracker.snapshot(),
    };
  }
}

@Module({
  imports: [NotifierModule],
  providers: [
    SingletonCounterService,
    TransientIdService,
    RequestTraceService,
    LifecycleTrackerService,
  ],
  exports: [
    SingletonCounterService,
    TransientIdService,
    RequestTraceService,
    LifecycleTrackerService,
  ],
})
export class ScopeModule {}
