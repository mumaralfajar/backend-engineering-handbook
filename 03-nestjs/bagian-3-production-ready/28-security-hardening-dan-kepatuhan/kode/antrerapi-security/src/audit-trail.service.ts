import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface AuditEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly actorId: string;
  readonly action: string;
  readonly before: Record<string, unknown>;
  readonly after: Record<string, unknown>;
  readonly occurredAt: string;
}

@Injectable()
export class AuditTrailService {
  private readonly entries: AuditEntry[] = [];

  append(input: Omit<AuditEntry, 'id' | 'occurredAt'>): AuditEntry {
    const entry: AuditEntry = Object.freeze({
      id: randomUUID(),
      tenantId: input.tenantId,
      actorId: input.actorId,
      action: input.action,
      before: Object.freeze({ ...input.before }),
      after: Object.freeze({ ...input.after }),
      occurredAt: new Date().toISOString(),
    });
    this.entries.push(entry);
    return entry;
  }

  listByTenant(tenantId: string): readonly AuditEntry[] {
    return Object.freeze(this.entries.filter((e) => e.tenantId === tenantId));
  }
}
