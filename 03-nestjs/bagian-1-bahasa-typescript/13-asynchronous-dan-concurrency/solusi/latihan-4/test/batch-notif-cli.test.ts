import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { kirimBatchNotifAsync } from '../src/batch-notif-cli.ts';

describe('latihan-4 batch notif CLI async', () => {
  it('sukses jika timeout cukup dan dibatalkan bila timeout terlalu pendek', async () => {
    const ok = await kirimBatchNotifAsync(500, ['A', 'B']);
    assert.deepEqual(ok, { terkirim: 2, gagal: 0 });
    const batal = await kirimBatchNotifAsync(1, ['A', 'B']);
    assert.equal(batal.gagal, 2);
  });
});
