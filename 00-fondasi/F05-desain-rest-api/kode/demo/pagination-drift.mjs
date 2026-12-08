// File: demo/pagination-drift.mjs
// Apa yang terjadi bila ada data baru di antara pengambilan halaman 1 dan halaman 2?
import { newestFirst, paginateByCursor, paginateByOffset } from '../src/pagination.mjs';
import { createStore } from '../src/store.mjs';

const ids = (result) => result.data.map((order) => order.id).join(', ');
const { orders } = createStore();
const byOffset = (offset) => paginateByOffset([...orders].sort(newestFirst), { limit: 2, offset });

const offsetPage1 = byOffset(0);
const cursorPage1 = paginateByCursor(orders, { limit: 2 });

orders.push({ id: 'ord-0006', createdAt: '2026-01-06T03:00:00.000Z' }); // pesanan baru masuk

const offsetPage2 = byOffset(2);
const cursorPage2 = paginateByCursor(orders, { limit: 2, after: cursorPage1.page.nextCursor });

console.log(`offset  halaman 1: ${ids(offsetPage1)}`);
console.log(`offset  halaman 2: ${ids(offsetPage2)}`);
console.log(`cursor  halaman 1: ${ids(cursorPage1)}`);
console.log(`cursor  halaman 2: ${ids(cursorPage2)}`);
