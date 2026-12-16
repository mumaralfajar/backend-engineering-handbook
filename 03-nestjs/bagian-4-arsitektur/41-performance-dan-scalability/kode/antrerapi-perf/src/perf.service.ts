import { Injectable } from '@nestjs/common';

@Injectable()
export class PerfService {
  private readonly cache = new Map<string, string>();
  private readonly maxCacheEntries = 3;

  computePercentile(samplesMs: number[], percentile: number): number {
    if (samplesMs.length === 0) return 0;
    const sorted = [...samplesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil((percentile / 100) * sorted.length) - 1);
    return sorted[idx];
  }

  findAvailableNaive(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const available: string[] = [];
    for (const s of slots) {
      let taken = false;
      for (const b of booked) {
        ops += 1;
        if (s === b) {
          taken = true;
          break;
        }
      }
      if (!taken) available.push(s);
    }
    return { available, ops };
  }

  findAvailableIndexed(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const bookedSet = new Set<string>();
    for (const b of booked) {
      ops += 1;
      bookedSet.add(b);
    }
    const available: string[] = [];
    for (const s of slots) {
      ops += 1;
      if (!bookedSet.has(s)) available.push(s);
    }
    return { available, ops };
  }

  putBoundedCache(key: string, value: string): number {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value!;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
    return this.cache.size;
  }

  hasCacheKey(key: string): boolean {
    return this.cache.has(key);
  }
}
