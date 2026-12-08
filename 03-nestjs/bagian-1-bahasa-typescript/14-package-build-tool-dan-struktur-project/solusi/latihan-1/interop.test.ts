import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hitungNetoSen } from './interop.ts';

describe('Latihan 1 · ESM + CommonJS interop', () => {
  it('mengurangi potongan dari modul .cjs via createRequire', () => {
    assert.equal(hitungNetoSen(30_000_00), 25_000_00);
    assert.equal(hitungNetoSen(10_000_00), 10_000_00);
  });
});
