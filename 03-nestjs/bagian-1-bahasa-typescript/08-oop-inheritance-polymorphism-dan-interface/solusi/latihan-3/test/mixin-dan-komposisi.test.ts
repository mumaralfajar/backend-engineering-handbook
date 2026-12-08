import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { OrderKomposisi, StudioBertag } from '../src/mixin-dan-komposisi.ts';

describe('latihan-3 mixin-dan-komposisi', () => {
  it('mixin dan komposisi berjalan bersih tanpa inheritance dalam', () => {
    const s = new StudioBertag('Senja');
    assert.equal(s.nama, 'Senja');
    assert.equal(s.tagLabel('SNJ'), '[TAG:SNJ]');
    const ord = new OrderKomposisi({ hitungSen: (j) => j * 150_000_00 });
    assert.equal(ord.total(2), 300_000_00);
  });
});
