import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PaketStudio } from './paket-studio.ts';

describe('latihan-1 paket-studio', () => {
  it('memvalidasi constructor dan menghitung instance via static field', () => {
    const sebelum = PaketStudio.totalPaketDibuat;
    const p = new PaketStudio('  snj-rekam ', 60);
    assert.equal(p.kode, 'SNJ-REKAM');
    assert.equal(PaketStudio.totalPaketDibuat, sebelum + 1);
    assert.throws(() => new PaketStudio('ERR', 0), RangeError);
  });
});
