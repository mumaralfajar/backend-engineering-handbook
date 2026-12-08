// File: test/product-service.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductRepository } from '../src/product-repository.mjs';
import { ProductService } from '../src/product-service.mjs';
import { TtlCache } from '../src/ttl-cache.mjs';

const newRepository = () => new ProductRepository([{ sku: 'KB-01', priceIdr: 250_000 }]);

test('100 request bersamaan hanya membaca database sekali', async () => {
  const repository = newRepository();
  const service = new ProductService(repository, new TtlCache());

  const results = await Promise.all(
    Array.from({ length: 100 }, () => service.getBySku('KB-01')),
  );

  assert.equal(repository.readCount, 1);
  assert.ok(results.every((p) => p.priceIdr === 250_000));
});

test('kegagalan tidak tersangkut: request berikutnya mencoba lagi', async () => {
  const repository = newRepository();
  const original = repository.findBySku.bind(repository);
  let fail = true;
  repository.findBySku = async (sku) => {
    if (fail) {
      fail = false;
      throw new Error('database sedang gangguan');
    }
    return original(sku);
  };
  const service = new ProductService(repository, new TtlCache());

  await assert.rejects(service.getBySku('KB-01'), /gangguan/);

  assert.equal((await service.getBySku('KB-01')).priceIdr, 250_000);
});
