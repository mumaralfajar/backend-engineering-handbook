import { Inject, Injectable } from '@nestjs/common';
import { buildTenantCacheKey } from './cache-key.js';
import { InMemoryTtlCacheStore } from './cache.store.js';

export const SLOT_LOADER = Symbol('SLOT_LOADER');
export type SlotLoaderFn = (tenantId: string, date: string, serviceId: string) => Promise<string[]>;

@Injectable()
export class AvailabilityService {
  private readonly bookedByTenantDate = new Map<string, Set<string>>();

  constructor(
    @Inject(InMemoryTtlCacheStore) private readonly cache: InMemoryTtlCacheStore,
    @Inject(SLOT_LOADER) private readonly loader: SlotLoaderFn,
  ) {}

  async getAvailability(tenantId: string, date: string, serviceId: string) {
    const key = buildTenantCacheKey(tenantId, 'availability', `${date}:${serviceId}`);
    return this.cache.getOrLoad(key, 60_000, async () => {
      const baseSlots = await this.loader(tenantId, date, serviceId);
      const booked = this.bookedByTenantDate.get(`${tenantId}:${date}`);
      if (!booked) return baseSlots;
      return baseSlots.filter((s) => !booked.has(s));
    });
  }

  createBooking(tenantId: string, date: string, slot: string) {
    const mapKey = `${tenantId}:${date}`;
    const set = this.bookedByTenantDate.get(mapKey) ?? new Set<string>();
    set.add(slot);
    this.bookedByTenantDate.set(mapKey, set);

    const invalidationPrefix = buildTenantCacheKey(tenantId, 'availability', `${date}:`);
    const invalidatedCount = this.cache.invalidateByPrefix(invalidationPrefix);
    return { tenantId, date, slot, invalidatedCount };
  }

  clearBookings(): void {
    this.bookedByTenantDate.clear();
  }
}
