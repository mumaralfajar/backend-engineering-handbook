// File: rantai.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { hitungRantai, menitGangguan } from './rantai.mjs';

const booking = { availability: 0.999, latencyMs: 40 };
const payment = { availability: 0.999, latencyMs: 300 };
const email = { availability: 0.999, latencyMs: 500 };

test('tiga service berurutan', () => {
  const hasil = hitungRantai([booking, payment, email]);
  assert.equal((hasil.availability * 100).toFixed(2), '99.70');
  assert.equal(hasil.latencyMs, 840);
  assert.equal(menitGangguan(hasil.availability).toFixed(1), '129.5');
});

test('email dipindah ke queue: tidak lagi masuk rantai request', () => {
  const hasil = hitungRantai([booking, payment]);
  assert.equal((hasil.availability * 100).toFixed(2), '99.80');
  assert.equal(hasil.latencyMs, 340);
  assert.equal(menitGangguan(hasil.availability).toFixed(1), '86.4');
});
