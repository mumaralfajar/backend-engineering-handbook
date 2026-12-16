import assert from 'node:assert/strict';
import { test } from 'node:test';

const services = new Map<string, { name: string; durationMin: number }>();

function createServiceSlice(input: { id: string; name: string; durationMin: number }) {
  if (!input.name || input.durationMin <= 0) throw new Error('Input layanan tidak valid');
  services.set(input.id, { name: input.name, durationMin: input.durationMin });
  return { id: input.id, ...services.get(input.id)! };
}

test('vertical slice menggabungkan validasi dan penyimpanan fitur CRUD sederhana', () => {
  const created = createServiceSlice({ id: 'srv-1', name: 'Potong Rambut', durationMin: 45 });
  assert.equal(created.durationMin, 45);
  assert.throws(() => createServiceSlice({ id: 'srv-2', name: '', durationMin: 0 }));
});
