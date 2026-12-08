// File: test/product-service.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductRepository } from '../src/product-repository.mjs';
import { ProductService } from '../src/product-service.mjs';
import { TtlCache } from '../src/ttl-cache.mjs';

function setup() {
  const time = { now: 0 };
  const repository = new ProductRepository([
    { sku: 'KB-01', name: 'Keyboard', priceIdr: 250_000 },
  ]);
  const service = new ProductService(repository, new TtlCache({ clock: () => time.now }));
  return { time, repository, service };
}

test('baca kedua dilayani cache, database hanya dibaca sekali', async () => {
  const { repository, service } = setup();

  await service.getBySku('KB-01');
  await service.getBySku('KB-01');

  assert.equal(repository.readCount, 1);
});

test('setelah TTL habis, database dibaca lagi', async () => {
  const { time, repository, service } = setup();

  await service.getBySku('KB-01');
  time.now += 60_000;
  await service.getBySku('KB-01');

  assert.equal(repository.readCount, 2);
});

test('changePrice menginvalidasi sehingga baca berikutnya mendapat harga baru', async () => {
  const { repository, service } = setup();
  await service.getBySku('KB-01');

  await service.changePrice('KB-01', 275_000);

  assert.equal((await service.getBySku('KB-01')).priceIdr, 275_000);
  assert.equal(repository.readCount, 2);
});

test('write-through: harga baru langsung ada di cache', async () => {
  const { repository, service } = setup();
  await service.getBySku('KB-01');

  await service.changePriceWriteThrough('KB-01', 300_000);

  assert.equal((await service.getBySku('KB-01')).priceIdr, 300_000);
  assert.equal(repository.readCount, 1);
});

test('produk yang tidak ada tidak di-cache', async () => {
  const { repository, service } = setup();

  assert.equal(await service.getBySku('XX-99'), null);
  assert.equal(await service.getBySku('XX-99'), null);
  assert.equal(repository.readCount, 2);
});
