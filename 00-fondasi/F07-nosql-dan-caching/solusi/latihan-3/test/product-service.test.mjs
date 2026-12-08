// File: test/product-service.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductRepository } from '../src/product-repository.mjs';
import { ProductService } from '../src/product-service.mjs';
import { TtlCache } from '../src/ttl-cache.mjs';

function setup() {
  const time = { now: 0 };
  const repository = new ProductRepository([{ sku: 'KB-01', priceIdr: 250_000 }]);
  const service = new ProductService(repository, new TtlCache({ clock: () => time.now }));
  return { time, repository, service };
}

test('SKU yang tidak ada hanya sekali membebani database', async () => {
  const { repository, service } = setup();

  assert.equal(await service.getBySku('XX-99'), null);
  assert.equal(await service.getBySku('XX-99'), null);

  assert.equal(repository.readCount, 1);
});

test('hasil "tidak ada" kedaluwarsa dalam 5 detik', async () => {
  const { time, repository, service } = setup();
  await service.getBySku('XX-99');

  time.now = 5_000;
  await service.getBySku('XX-99');

  assert.equal(repository.readCount, 2);
});

test('produk yang ada tetap di-cache 60 detik', async () => {
  const { time, repository, service } = setup();
  await service.getBySku('KB-01');

  time.now = 59_999;
  await service.getBySku('KB-01');

  assert.equal(repository.readCount, 1);
});
