// File: idempotent-handler.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationHandler, createProcessedStore } from './idempotent-handler.mjs';

const message = { id: 'evt-1', bookingId: 'bk-001', email: 'sari@example.com' };

function setup() {
  const sent = [];
  const emailSender = {
    isDown: false,
    async send(to) {
      if (this.isDown) throw new Error('server email tidak merespons');
      sent.push(to);
    },
  };
  const processedStore = createProcessedStore();
  return { sent, emailSender, handle: createNotificationHandler({ emailSender, processedStore }) };
}

test('message yang sama dua kali hanya mengirim satu email', async () => {
  const { sent, handle } = setup();
  await handle(message);
  await handle(message);
  assert.equal(sent.length, 1);
});

test('dua pengiriman bersamaan tetap satu email', async () => {
  const { sent, handle } = setup();
  await Promise.all([handle(message), handle(message)]);
  assert.equal(sent.length, 1);
});

test('gagal kirim tidak menandai message sebagai selesai', async () => {
  const { sent, emailSender, handle } = setup();
  emailSender.isDown = true;
  await assert.rejects(handle(message));
  emailSender.isDown = false;
  await handle(message);
  assert.equal(sent.length, 1);
});
