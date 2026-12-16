import assert from 'node:assert/strict';
import test from 'node:test';

export class BookingBuilder {
  private data = {
    id: 'bkg-default',
    tenantSlug: 'salon-melati',
    serviceName: 'Potong + Cuci',
    priceIdr: 75000,
  };

  forTenant(tenantSlug: string): this {
    this.data.tenantSlug = tenantSlug;
    return this;
  }

  withPriceIdr(priceIdr: number): this {
    this.data.priceIdr = priceIdr;
    return this;
  }

  build() {
    return { ...this.data };
  }
}

test('BookingBuilder menghasilkan fixture bersih dengan override selektif', () => {
  const b = new BookingBuilder().forTenant('barber-jaya').withPriceIdr(50000).build();
  assert.equal(b.tenantSlug, 'barber-jaya');
  assert.equal(b.priceIdr, 50000);
  assert.equal(b.serviceName, 'Potong + Cuci');
});
