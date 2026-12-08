// File: test/config.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../src/config.mjs';

test('memakai default bila environment kosong', () => {
  assert.deepEqual(readConfig({}), { port: 3000, instanceName: 'instance-3000' });
});

test('gagal cepat bila PORT bukan angka', () => {
  assert.throws(() => readConfig({ PORT: 'abc' }), /PORT tidak valid/);
});
