// File: antrerapi-di/test/custom-providers.spec.ts
import 'reflect-metadata';
import {
  forwardRef,
  Inject,
  Injectable,
  Module,
  Scope,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { NotifierModule, WhatsAppNotifierService } from '../src/notifier/notifier.module.js';
import { PolicyModule, PolicyService } from '../src/policy/policy.module.js';
import { TransientIdService } from '../src/scope/scope.module.js';
import {
  CLOCK_TOKEN,
  NOTIFIER_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Notifier,
} from '../src/tokens.js';

@Injectable()
class AlphaTransientConsumer {
  public readonly transient: TransientIdService;

  public constructor(transient: TransientIdService) {
    this.transient = transient;
  }
}

@Injectable()
class BetaTransientConsumer {
  public readonly transient: TransientIdService;

  public constructor(transient: TransientIdService) {
    this.transient = transient;
  }
}

@Injectable()
class BookingScheduleCoord {
  private readonly reminder: unknown;

  public constructor(
    @Inject(forwardRef(() => ReminderDispatchCoord)) reminder: unknown,
  ) {
    this.reminder = reminder;
  }

  public describeLink(): string {
    const target = this.reminder as ReminderDispatchCoord;
    return `schedule->${target.channelName()}`;
  }
}

@Injectable()
class ReminderDispatchCoord {
  private readonly schedule: unknown;

  public constructor(
    @Inject(forwardRef(() => BookingScheduleCoord)) schedule: unknown,
  ) {
    this.schedule = schedule;
  }

  public channelName(): string {
    return 'wa-reminder';
  }

  public hasScheduleRef(): boolean {
    return Boolean(this.schedule);
  }
}

@Module({
  providers: [BookingScheduleCoord, ReminderDispatchCoord],
  exports: [BookingScheduleCoord, ReminderDispatchCoord],
})
class ForwardRefDemoModule {}

describe('NestJS DI Custom Providers, Scopes & forwardRef', () => {
  it('PolicyModule.forRoot + useValue override + useExisting identity', async () => {
    const fixedDate = new Date('2026-12-08T08:30:00Z');
    const moduleRef = await Test.createTestingModule({
      imports: [
        NotifierModule,
        PolicyModule.forRoot({
          environmentLabel: 'Staging Salon Rules',
          platformFeePct: 10n,
          minBookingIdr: 25000n,
        }),
      ],
    })
      .overrideProvider(CLOCK_TOKEN)
      .useValue({ now: () => fixedDate })
      .overrideProvider(NOTIFIER_TOKEN)
      .useClass(WhatsAppNotifierService)
      .compile();

    const policyService = moduleRef.get(PolicyService);
    const quote = policyService.calculateQuote('studio-senja', 100000n);

    expect(quote.timeZone).toBe('Asia/Makassar');
    expect(quote.feeIdr).toBe('10000');
    expect(quote.totalPriceIdr).toBe('110000');
    expect(quote.calculatedAtUtc).toBe('2026-12-08T08:30:00.000Z');

    const notifier = moduleRef.get<Notifier>(NOTIFIER_TOKEN);
    const alias = moduleRef.get<Notifier>(PRIMARY_NOTIFIER_ALIAS);
    expect(notifier.channel).toBe('whatsapp-business');
    expect(notifier).toBe(alias);

    await moduleRef.close();
  });

  it('Scope.TRANSIENT menghasilkan instans berbeda pada tiap titik injeksi', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        { provide: TransientIdService, useClass: TransientIdService, scope: Scope.TRANSIENT },
        AlphaTransientConsumer,
        BetaTransientConsumer,
      ],
    }).compile();

    const alpha = moduleRef.get(AlphaTransientConsumer);
    const beta = moduleRef.get(BetaTransientConsumer);

    expect(alpha.transient).not.toBe(beta.transient);
    expect(alpha.transient.instanceId).not.toBe(beta.transient.instanceId);

    await moduleRef.close();
  });

  it('forwardRef memecahkan circular dependency antar dua provider jika terpaksa ada', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ForwardRefDemoModule],
    }).compile();

    const schedule = moduleRef.get(BookingScheduleCoord);
    const reminder = moduleRef.get(ReminderDispatchCoord);

    expect(schedule.describeLink()).toBe('schedule->wa-reminder');
    expect(reminder.hasScheduleRef()).toBe(true);

    await moduleRef.close();
  });
});
