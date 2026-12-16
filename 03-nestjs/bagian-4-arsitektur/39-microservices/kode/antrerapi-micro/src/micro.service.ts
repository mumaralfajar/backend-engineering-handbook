import { Injectable } from '@nestjs/common';

export interface SagaResult {
  status: 'COMPLETED' | 'COMPENSATED';
  billingAction: 'CHARGED' | 'REFUNDED_COMPENSATED';
  entitlementPlan: 'FREE' | 'PRO' | 'BUSINESS';
  ownerNotified: boolean;
}

@Injectable()
export class MicroService {
  private notificationOnline = true;
  private readonly outboxBuffer: { id: string; message: string }[] = [];
  private readonly deliveredNotifications: { id: string; message: string }[] = [];
  private readonly deliveredIds = new Set<string>();

  setNotificationServiceState(online: boolean): { online: boolean; flushed: number } {
    this.notificationOnline = online;
    const flushed = online ? this.flushOutbox() : 0;
    return { online, flushed };
  }

  enqueueNotification(id: string, message: string): { buffered: boolean; deliveredCount: number } {
    this.outboxBuffer.push({ id, message });
    if (this.notificationOnline) {
      this.flushOutbox();
    }
    return { buffered: !this.notificationOnline, deliveredCount: this.deliveredNotifications.length };
  }

  private flushOutbox(): number {
    if (!this.notificationOnline) return 0;
    let count = 0;
    while (this.outboxBuffer.length > 0) {
      const item = this.outboxBuffer.shift()!;
      if (!this.deliveredIds.has(item.id)) {
        this.deliveredIds.add(item.id);
        this.deliveredNotifications.push(item);
        count++;
      }
    }
    return count;
  }

  getDelivered(): { id: string; message: string }[] {
    return [...this.deliveredNotifications];
  }

  runUpgradePlanSaga(tenantId: string, targetPlan: 'PRO' | 'BUSINESS', simulateEntitlementFail: boolean): SagaResult {
    if (simulateEntitlementFail) {
      this.enqueueNotification(`saga-comp-${tenantId}`, `Kompensasi upgrade ${targetPlan} untuk ${tenantId}`);
      return {
        status: 'COMPENSATED',
        billingAction: 'REFUNDED_COMPENSATED',
        entitlementPlan: 'PRO',
        ownerNotified: true,
      };
    }
    return {
      status: 'COMPLETED',
      billingAction: 'CHARGED',
      entitlementPlan: targetPlan,
      ownerNotified: true,
    };
  }
}
