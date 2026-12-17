import { Injectable } from '@nestjs/common';

@Injectable()
export class CloudOpsService {
  private activeRevision = 'antrerapi-api-0002';
  private previousRevision = 'antrerapi-api-0001';
  private readonly tenantFlags = new Map<string, Set<string>>();

  validateExpandContractSql(sql: string): { safe: boolean; reason?: string } {
    if (/\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b/i.test(sql)) {
      return {
        safe: false,
        reason: 'Migrasi destruktif (DROP/RENAME COLUMN) dilarang sebelum fase Contract terpisah',
      };
    }
    return { safe: true };
  }

  rollbackRevision(): { activeRevision: string; rolledBackFrom: string } {
    const failed = this.activeRevision;
    this.activeRevision = this.previousRevision;
    return { activeRevision: this.activeRevision, rolledBackFrom: failed };
  }

  setFeatureFlag(tenantSlug: string, flag: string, enabled: boolean) {
    const flags = this.tenantFlags.get(tenantSlug) ?? new Set<string>();
    if (enabled) flags.add(flag);
    else flags.delete(flag);
    this.tenantFlags.set(tenantSlug, flags);
    return { tenantSlug, flag, enabled };
  }

  isFlagEnabled(tenantSlug: string, flag: string): boolean {
    return this.tenantFlags.get(tenantSlug)?.has(flag) ?? false;
  }

  maskGatewaySecret(rawSecret: string): string {
    if (rawSecret.length <= 4) return '****';
    return '*'.repeat(rawSecret.length - 4) + rawSecret.slice(-4);
  }
}
