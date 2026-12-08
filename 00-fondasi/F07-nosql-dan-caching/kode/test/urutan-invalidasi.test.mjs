// File: test/urutan-invalidasi.test.mjs
// Membuktikan kenapa urutan "hapus cache, baru tulis database" salah.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductRepository } from '../src/product-repository.mjs';
import { ProductService } from '../src/product-service.mjs';
import { TtlCache } from '../src/ttl-cache.mjs';

test('hapus cache sebelum menulis database meninggalkan data basi', async () => {
  const repository = new ProductRepository([{ sku: 'KB-01', priceIdr: 250_000 }]);
  const cache = new TtlCache();
  const service = new ProductService(repository, cache);

  // Versi SALAH, dengan request baca yang menyelip di tengah.
  cache.delete('product:KB-01');
  await service.getBySku('KB-01'); // request lain: miss, mengisi harga lama
  await repository.updatePrice('KB-01', 275_000);

  assert.equal((await service.getBySku('KB-01')).priceIdr, 250_000); // basi!
});
