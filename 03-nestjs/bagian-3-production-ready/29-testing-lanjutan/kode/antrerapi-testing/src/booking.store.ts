import { Injectable } from '@nestjs/common';

export interface BookingEntity {
  id: string;
  tenantSlug: string;
  customerName: string;
  startsAtIso: string;
  status: 'CONFIRMED' | 'CANCELLED';
}

@Injectable()
export class BookingStore {
  private readonly items = new Map<string, BookingEntity>();

  save(item: BookingEntity): BookingEntity {
    this.items.set(item.id, item);
    return item;
  }

  findByTenantAndId(tenantSlug: string, id: string): BookingEntity | undefined {
    const item = this.items.get(id);
    if (!item || item.tenantSlug !== tenantSlug) {
      return undefined;
    }
    return item;
  }

  clear(): void {
    this.items.clear();
  }
}
