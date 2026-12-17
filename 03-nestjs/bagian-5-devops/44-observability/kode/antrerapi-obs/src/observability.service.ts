import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

export interface StructuredLogEntry {
  level: 'info' | 'error';
  trace_id: string;
  message: string;
  context: Record<string, unknown>;
}

@Injectable()
export class ObservabilityService {
  private totalRequests = 0;
  private totalErrors = 0;
  private readonly logs: StructuredLogEntry[] = [];

  resolveTraceId(traceparent?: string): string {
    if (traceparent) {
      const parts = traceparent.split('-');
      if (parts.length >= 2 && /^[0-9a-f]{32}$/i.test(parts[1]!)) {
        return parts[1]!;
      }
    }
    return randomBytes(16).toString('hex');
  }

  recordRedactedLog(traceId: string, message: string, rawContext: Record<string, unknown>, isError = false): StructuredLogEntry {
    this.totalRequests += 1;
    if (isError) this.totalErrors += 1;

    const sensitiveKeys = new Set(['phone', 'email', 'authorization', 'token', 'secret']);
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawContext)) {
      sanitized[key] = sensitiveKeys.has(key.toLowerCase()) ? '[REDACTED]' : value;
    }

    const entry: StructuredLogEntry = {
      level: isError ? 'error' : 'info',
      trace_id: traceId,
      message,
      context: sanitized,
    };
    this.logs.push(entry);
    return entry;
  }

  formatPrometheusMetrics(): string {
    return [
      '# HELP antrerapi_http_requests_total Total HTTP requests',
      '# TYPE antrerapi_http_requests_total counter',
      `antrerapi_http_requests_total ${this.totalRequests}`,
      '# HELP antrerapi_http_errors_total Total HTTP error responses',
      '# TYPE antrerapi_http_errors_total counter',
      `antrerapi_http_errors_total ${this.totalErrors}`,
    ].join('\n');
  }

  calculateBurnRate(sloTargetPct: number, observedErrorRatePct: number): { burnRate: number; alertFiring: boolean } {
    const errorBudgetPct = 100 - sloTargetPct;
    const burnRate = errorBudgetPct > 0 ? Number((observedErrorRatePct / errorBudgetPct).toFixed(2)) : 0;
    return { burnRate, alertFiring: burnRate > 14 };
  }
}
