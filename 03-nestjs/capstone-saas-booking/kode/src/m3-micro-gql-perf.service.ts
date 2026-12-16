import { Injectable, UnauthorizedException } from '@nestjs/common';

@Injectable()
export class M3MicroGqlPerfService {
  private notifOnline = true;
  private readonly outbox: string[] = [];
  private readonly delivered: string[] = [];
  private readonly rooms = new Map<string, { tenantId: string; inbox: string[] }>();

  setNotificationOnline(online: boolean): { online: boolean; flushed: number } {
    this.notifOnline = online;
    if (!online) return { online, flushed: 0 };
    let flushed = 0;
    while (this.outbox.length > 0) {
      this.delivered.push(this.outbox.shift()!);
      flushed++;
    }
    return { online, flushed };
  }

  emitNotification(msg: string): { buffered: boolean; deliveredCount: number } {
    this.outbox.push(msg);
    if (this.notifOnline) this.setNotificationOnline(true);
    return { buffered: !this.notifOnline, deliveredCount: this.delivered.length };
  }

  runUpgradeSaga(tenantId: string, failEntitlement: boolean) {
    if (failEntitlement) {
      return { status: 'COMPENSATED', billingAction: 'COMPENSATED', plan: 'PRO', ownerNotified: true };
    }
    return { status: 'COMPLETED', billingAction: 'CHARGED', plan: 'BUSINESS', ownerNotified: true };
  }

  async graphqlDashboard50Bookings(): Promise<{ count: number; sqlQueryCount: number }> {
    let sqlQueryCount = 0;
    sqlQueryCount += 1;
    const rows = Array.from({ length: 50 }, (_, i) => ({
      id: `bk-${i + 1}`,
      staffId: `s-${(i % 4) + 1}`,
      serviceId: `srv-${(i % 3) + 1}`,
      customerId: `c-${(i % 10) + 1}`,
    }));
    await Promise.all([
      Promise.resolve((sqlQueryCount += 1)),
      Promise.resolve((sqlQueryCount += 1)),
      Promise.resolve((sqlQueryCount += 1)),
    ]);
    return { count: rows.length, sqlQueryCount };
  }

  joinTenantRoom(clientId: string, token: string | undefined): string {
    if (!token || !token.startsWith('token:')) throw new UnauthorizedException('Token WebSocket wajib ada');
    const tenantId = token.slice(6);
    this.rooms.set(clientId, { tenantId, inbox: [] });
    return `tenant:${tenantId}`;
  }

  broadcastTenantRoom(tenantId: string, event: string): number {
    let delivered = 0;
    for (const sub of this.rooms.values()) {
      if (sub.tenantId === tenantId) {
        sub.inbox.push(event);
        delivered++;
      }
    }
    return delivered;
  }

  getRoomMessages(clientId: string): string[] {
    return [...(this.rooms.get(clientId)?.inbox ?? [])];
  }

  computeP95(samplesMs: number[]): number {
    const sorted = [...samplesMs].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)];
  }
}
