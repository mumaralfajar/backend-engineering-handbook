// File: ticket-service.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createTicketService as createStatefulService } from '../../kode/src/ticket-counter.mjs';
import { createCounterStore, createTicketService } from './ticket-service.mjs';

test('masalah awal: dua instance stateful memberi nomor yang sama', async () => {
  const a = createStatefulService();
  const b = createStatefulService();
  assert.equal(await a.takeNumber(), 1);
  assert.equal(await b.takeNumber(), 1);
});

test('dua instance tidak pernah memberi nomor yang sama', async () => {
  const counterStore = createCounterStore();
  const a = createTicketService({ counterStore, branch: 'bandung' });
  const b = createTicketService({ counterStore, branch: 'bandung' });

  const numbers = await Promise.all(
    Array.from({ length: 100 }, (_, i) => (i % 2 === 0 ? a : b).takeNumber()),
  );

  assert.equal(new Set(numbers).size, 100);
});

test('instance baru melanjutkan nomor, bukan mulai dari 1', async () => {
  const counterStore = createCounterStore();
  await createTicketService({ counterStore, branch: 'bandung' }).takeNumber();
  const restarted = createTicketService({ counterStore, branch: 'bandung' });
  assert.equal(await restarted.takeNumber(), 2);
});

test('cabang berbeda punya urutan sendiri', async () => {
  const counterStore = createCounterStore();
  await createTicketService({ counterStore, branch: 'bandung' }).takeNumber();
  const other = createTicketService({ counterStore, branch: 'depok' });
  assert.equal(await other.takeNumber(), 1);
});
