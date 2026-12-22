import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ROOT_CONTEXT, TraceFlags, trace } from '@opentelemetry/api';
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
  type ReadableSpan,
} from '@opentelemetry/sdk-trace-base';
import { randomBytes } from 'node:crypto';

export interface StructuredLogEntry {
  level: 'info' | 'error';
  trace_id: string;
  message: string;
  context: Record<string, unknown>;
}

const TRACEPARENT_PATTERN = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

@Injectable()
export class ObservabilityService implements OnModuleDestroy {
  private totalRequests = 0;
  private totalErrors = 0;
  private readonly logs: StructuredLogEntry[] = [];

  // Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan OTLPTraceExporter.
  private readonly spanExporter = new InMemorySpanExporter();
  private readonly tracerProvider = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(this.spanExporter)],
  });
  private readonly tracer = this.tracerProvider.getTracer('antrerapi-obs', '1.0.0');

  async onModuleDestroy(): Promise<void> {
    await this.tracerProvider.shutdown();
  }

  resolveTraceId(traceparent?: string): string {
    if (traceparent) {
      const parts = traceparent.split('-');
      if (parts.length >= 2 && /^[0-9a-f]{32}$/i.test(parts[1]!)) {
        return parts[1]!;
      }
    }
    return randomBytes(16).toString('hex');
  }

  /**
   * Memulai span OpenTelemetry nyata sebagai anak dari konteks W3C `traceparent` yang masuk.
   * Atribut span hanya berisi data non-PII; nomor telepon mentah tidak pernah dilampirkan.
   */
  traceBookingOperation(
    traceparent: string | undefined,
    tenantSlug: string,
    rawContext: Record<string, unknown>,
  ): { traceId: string; log: StructuredLogEntry } {
    const match = traceparent ? TRACEPARENT_PATTERN.exec(traceparent) : null;
    const parentContext = match
      ? trace.setSpanContext(ROOT_CONTEXT, {
          traceId: match[1]!.toLowerCase(),
          spanId: match[2]!.toLowerCase(),
          traceFlags: TraceFlags.SAMPLED,
          isRemote: true,
        })
      : ROOT_CONTEXT;

    const span = this.tracer.startSpan(
      'booking.trace',
      {
        attributes: {
          'tenant.slug': tenantSlug,
          'customer.phone.redacted': '[REDACTED]',
        },
      },
      parentContext,
    );
    const traceId = span.spanContext().traceId;
    try {
      return { traceId, log: this.recordRedactedLog(traceId, 'Booking diproses', rawContext) };
    } finally {
      span.end();
    }
  }

  getFinishedSpans(): ReadableSpan[] {
    return this.spanExporter.getFinishedSpans();
  }

  resetSpans(): void {
    this.spanExporter.reset();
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
