import { Injectable } from '@nestjs/common';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface BookingCsvRow {
  id: string;
  tenantSlug: string;
  amountIdr: number;
}

@Injectable()
export class NodeInternalsService {
  private readonly maxCacheEntries = 3;
  private readonly boundedCache = new Map<string, string>();

  async streamCsvWithBackpressure(rowCount: number): Promise<{ totalRows: number; bytesWritten: number }> {
    let generated = 0;
    const source = new Readable({
      objectMode: true,
      highWaterMark: 16,
      read() {
        if (generated >= rowCount) {
          this.push(null);
          return;
        }
        generated++;
        const row: BookingCsvRow = {
          id: `BK-${generated}`,
          tenantSlug: 'salon-melati',
          amountIdr: 85000,
        };
        this.push(row);
      },
    });

    let headerEmitted = false;
    const toCsv = new Transform({
      writableObjectMode: true,
      transform(row: BookingCsvRow, _enc, cb) {
        const prefix = headerEmitted ? '' : 'id,tenantSlug,amountIdr\n';
        headerEmitted = true;
        cb(null, `${prefix}${row.id},${row.tenantSlug},${row.amountIdr}\n`);
      },
    });

    let bytesWritten = 0;
    const sink = new Writable({
      highWaterMark: 64,
      write(chunk: Buffer, _enc, cb) {
        bytesWritten += chunk.byteLength;
        cb();
      },
    });

    await pipeline(source, toCsv, sink);
    return { totalRows: generated, bytesWritten };
  }

  putBoundedCache(key: string, value: string): { size: number } {
    if (this.boundedCache.has(key)) {
      this.boundedCache.delete(key);
    } else if (this.boundedCache.size >= this.maxCacheEntries) {
      const oldestKey = this.boundedCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.boundedCache.delete(oldestKey);
      }
    }
    this.boundedCache.set(key, value);
    return { size: this.boundedCache.size };
  }

  getBoundedCacheSnapshot(): string[] {
    return Array.from(this.boundedCache.keys());
  }

  sampleDiagnostics(): { rssBytes: number; eventLoopMeanMs: number } {
    const histogram = monitorEventLoopDelay({ resolution: 10 });
    histogram.enable();
    histogram.disable();
    return {
      rssBytes: process.memoryUsage().rss,
      eventLoopMeanMs: Number((histogram.mean / 1_000_000).toFixed(3)),
    };
  }
}
