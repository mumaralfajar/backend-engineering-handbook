import type { BookingEntity } from '../../src/booking.store.js';

export class BookingBuilder {
  private entity: BookingEntity = {
    id: 'bkg-melati-1',
    tenantSlug: 'salon-melati',
    customerName: 'Rina Wijaya',
    startsAtIso: '2026-12-10T10:00:00.000Z',
    status: 'CONFIRMED',
  };

  withId(id: string): this {
    this.entity.id = id;
    return this;
  }

  forTenant(tenantSlug: string): this {
    this.entity.tenantSlug = tenantSlug;
    return this;
  }

  startsAt(startsAtIso: string): this {
    this.entity.startsAtIso = startsAtIso;
    return this;
  }

  build(): BookingEntity {
    return { ...this.entity };
  }
}
