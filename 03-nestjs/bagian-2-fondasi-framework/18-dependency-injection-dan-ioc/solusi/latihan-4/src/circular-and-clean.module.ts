import { forwardRef, Inject, Injectable, Module } from '@nestjs/common';

// Bagian A: Solusi sementara memakai forwardRef
@Injectable()
export class CircularBookingService {
  private readonly reminderService: unknown;

  public constructor(
    @Inject(forwardRef(() => CircularReminderService))
    reminderService: unknown,
  ) {
    this.reminderService = reminderService;
  }

  public isPreferredOptIn(customerId: string): boolean {
    return customerId.startsWith('vip-');
  }

  public createSummary(customerId: string): string {
    const reminder = this.reminderService as CircularReminderService;
    return `${customerId}:${reminder.channelFor(customerId)}`;
  }
}

@Injectable()
export class CircularReminderService {
  private readonly bookingService: unknown;

  public constructor(
    @Inject(forwardRef(() => CircularBookingService))
    bookingService: unknown,
  ) {
    this.bookingService = bookingService;
  }

  public channelFor(customerId: string): string {
    const booking = this.bookingService as CircularBookingService;
    return booking.isPreferredOptIn(customerId) ? 'whatsapp' : 'sms';
  }
}

@Module({
  providers: [CircularBookingService, CircularReminderService],
  exports: [CircularBookingService, CircularReminderService],
})
export class LegacyCircularModule {}

// Bagian B: Refaktor bersih — ekstrak store bersama tanpa siklus
@Injectable()
export class CustomerPreferenceStore {
  public isPreferredOptIn(customerId: string): boolean {
    return customerId.startsWith('vip-');
  }
}

@Injectable()
export class CleanReminderService {
  private readonly store: CustomerPreferenceStore;

  public constructor(store: CustomerPreferenceStore) {
    this.store = store;
  }

  public channelFor(customerId: string): string {
    return this.store.isPreferredOptIn(customerId) ? 'whatsapp' : 'sms';
  }
}

@Injectable()
export class CleanBookingService {
  private readonly reminderService: CleanReminderService;

  public constructor(reminderService: CleanReminderService) {
    this.reminderService = reminderService;
  }

  public createSummary(customerId: string): string {
    return `${customerId}:${this.reminderService.channelFor(customerId)}`;
  }
}

@Module({
  providers: [
    CustomerPreferenceStore,
    CleanReminderService,
    CleanBookingService,
  ],
  exports: [
    CustomerPreferenceStore,
    CleanReminderService,
    CleanBookingService,
  ],
})
export class CleanAcyclicModule {}
