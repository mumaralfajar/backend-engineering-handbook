import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ukurLangkahLookup } from '../src/benchmark-koleksi.ts';

describe('latihan-4 benchmark-koleksi', () => {
  it('Map.get bekerja O(1) sedangkan Array.find memindai N langkah', () => {
    const res = ukurLangkahLookup(300);
    assert.equal(res.arrayFindLangkah, 300);
    assert.equal(res.mapGetLangkah, 1);
  });
});
