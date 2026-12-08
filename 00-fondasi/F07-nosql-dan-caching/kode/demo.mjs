// File: demo.mjs
import { ProductRepository } from './src/product-repository.mjs';
import { ProductService } from './src/product-service.mjs';
import { TtlCache } from './src/ttl-cache.mjs';

let now = 0; // jam palsu dalam milidetik
const clock = () => now;

const repository = new ProductRepository([
  { sku: 'KB-01', name: 'Keyboard', priceIdr: 250_000 },
]);
const instanceA = new ProductService(repository, new TtlCache({ clock }));
const instanceB = new ProductService(repository, new TtlCache({ clock }));

async function show(label, service) {
  const before = repository.readCount;
  const product = await service.getBySku('KB-01');
  const source = repository.readCount > before ? 'MISS, dari database' : 'HIT, dari cache';
  console.log(`${label}: harga ${product.priceIdr} (${source})`);
}

console.log('--- cache-aside ---');
await show('A baca ke-1', instanceA);
await show('A baca ke-2', instanceA);
await show('B baca ke-1', instanceB);

console.log('--- A mengubah harga lalu invalidasi cache miliknya ---');
await instanceA.changePrice('KB-01', 275_000);
await show('A baca', instanceA);
await show('B baca', instanceB);

console.log('--- 60 detik berlalu, TTL di B habis ---');
now += 60_000;
await show('B baca', instanceB);
