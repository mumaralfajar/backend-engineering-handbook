// File: antrerapi-di/src/notifier/notifier.module.ts
import { Inject, Injectable, Module } from '@nestjs/common';
import {
  CLOCK_TOKEN,
  DELIVERY_FORMATTER_TOKEN,
  NOTIFIER_TOKEN,
  PORTAL_LABEL_TOKEN,
  PRIMARY_NOTIFIER_ALIAS,
  type Clock,
  type DeliveryFormatter,
  type Notifier,
} from '../tokens.js';

@Injectable()
export class SmsNotifierService implements Notifier {
  public readonly channel = 'sms-gateway';
  private readonly formatter: DeliveryFormatter;

  public constructor(
    @Inject(DELIVERY_FORMATTER_TOKEN) formatter: DeliveryFormatter,
  ) {
    this.formatter = formatter;
  }

  public sendBookingNotice(tenantSlug: string, message: string): string {
    return this.formatter('SMS', `[${tenantSlug}] ${message}`);
  }
}

@Injectable()
export class WhatsAppNotifierService implements Notifier {
  public readonly channel = 'whatsapp-business';
  private readonly formatter: DeliveryFormatter;

  public constructor(
    @Inject(DELIVERY_FORMATTER_TOKEN) formatter: DeliveryFormatter,
  ) {
    this.formatter = formatter;
  }

  public sendBookingNotice(tenantSlug: string, message: string): string {
    return this.formatter('WA', `[${tenantSlug}] ${message}`);
  }
}

const systemClock: Clock = {
  now: () => new Date(),
};

@Module({
  providers: [
    SmsNotifierService,
    WhatsAppNotifierService,
    {
      provide: PORTAL_LABEL_TOKEN,
      useValue: 'AntreRapi Gateway',
    },
    {
      provide: CLOCK_TOKEN,
      useValue: systemClock,
    },
    {
      provide: DELIVERY_FORMATTER_TOKEN,
      useFactory: (label: string, clock: Clock): DeliveryFormatter => {
        return (channel: string, body: string) =>
          `${label} | ${channel} | ${clock.now().toISOString()} | ${body}`;
      },
      inject: [PORTAL_LABEL_TOKEN, CLOCK_TOKEN],
    },
    {
      provide: NOTIFIER_TOKEN,
      useClass: SmsNotifierService,
    },
    {
      provide: PRIMARY_NOTIFIER_ALIAS,
      useExisting: NOTIFIER_TOKEN,
    },
  ],
  exports: [
    CLOCK_TOKEN,
    PORTAL_LABEL_TOKEN,
    DELIVERY_FORMATTER_TOKEN,
    NOTIFIER_TOKEN,
    PRIMARY_NOTIFIER_ALIAS,
  ],
})
export class NotifierModule {}
