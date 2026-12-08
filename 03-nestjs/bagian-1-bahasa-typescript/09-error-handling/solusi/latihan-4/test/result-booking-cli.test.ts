import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pesanSlot } from '../src/result-booking-cli.ts';

describe('latihan-4 result-booking-cli', () => {
  it('mengembalikan Result sukses atau kode error secara deterministik', () => {
    assert.deepEqual(pesanSlot(4, 60), { ok: true, sisa: 3 });
    assert.deepEqual(pesanSlot(0, 60), { ok: false, kode: 'SLOT_PENUH' });
  });
});
