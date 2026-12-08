import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ringkasNotifAsync } from '../src/promise-allsettled.ts';

describe('latihan-2 promise-allsettled', () => {
  it('menghitung jumlah fulfilled dan rejected secara aman tanpa crash unhandled rejection', async () => {
    const res = await ringkasNotifAsync(['A', 'BAD', 'B']);
    assert.deepEqual(res, { berhasil: 2, ditolak: 1 });
  });
});
