// File: test/product-service.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductRepository } from '../src/product-repository.mjs';
import { ProductService } from '../src/product-service.mjs';
import { TtlCache } from '../src/ttl-cache.mjs';

// Repository yang menahan HASIL pembacaan pertama sampai release() dipanggil.
class SlowFirstReadRepository extends ProductRepository {
  #gate = Promise.withResolvers();
  #held = false;

  release() {
    this.#gate.resolve();
  }

  async findBySku(sku) {
    const row = await super.findBySku(sku); // data diambil sekarang (masih harga lama)
    if (!this.#held) {
      this.#held = true;
      await this.#gate.promise; // ...tetapi sampai ke pemanggil belakangan
    }
    return row;
  }
}

test('pembacaan lambat tidak menimpa cache dengan harga lama', async () => {
  const repository = new SlowFirstReadRepository([{ sku: 'KB-01', priceIdr: 250_000 }]);
  const service = new ProductService(repository, new TtlCache());

  const slowRead = service.getBySku('KB-01'); // miss, sedang membaca
  await service.changePrice('KB-01', 275_000); // update + invalidasi menyelip
  repository.release();
  await slowRead;

  assert.equal((await service.getBySku('KB-01')).priceIdr, 275_000);
});

test('tanpa perubahan, hasil pembacaan tetap di-cache', async () => {
  const repository = new ProductRepository([{ sku: 'KB-01', priceIdr: 250_000 }]);
  const service = new ProductService(repository, new TtlCache());

  await service.getBySku('KB-01');
  await service.getBySku('KB-01');

  assert.equal(repository.readCount, 1);
});
