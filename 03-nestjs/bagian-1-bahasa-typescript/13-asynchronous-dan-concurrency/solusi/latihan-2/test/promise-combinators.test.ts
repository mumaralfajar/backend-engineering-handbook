import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gabungLayananParalel } from '../src/promise-combinators.ts';

describe('latihan-2 promise combinators', () => {
  it('menggabungkan hasil paralel dan memilih cabang tercepat', async () => {
    const res = await gabungLayananParalel();
    assert.deepEqual(res, { total: 350_000, tercepat: 'PRIM' });
  });
});
