export class InternalBillingStore {
  private readonly monthlyUsage = new Map<string, number>([['ten-a', 49]]);
  private readonly monthlyLimit = new Map<string, number>([['ten-a', 50]]);

  getUsage(tenantId: string): { used: number; limit: number } {
    return {
      used: this.monthlyUsage.get(tenantId) ?? 0,
      limit: this.monthlyLimit.get(tenantId) ?? 50,
    };
  }

  increment(tenantId: string): void {
    this.monthlyUsage.set(tenantId, (this.monthlyUsage.get(tenantId) ?? 0) + 1);
  }
}
