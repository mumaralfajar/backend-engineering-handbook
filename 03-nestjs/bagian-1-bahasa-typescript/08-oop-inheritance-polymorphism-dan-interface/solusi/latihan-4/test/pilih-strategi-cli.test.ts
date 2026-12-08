import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { jalankanStrategi } from '../src/pilih-strategi-cli.ts';

describe('latihan-4 pilih-strategi-cli', () => {
  it('memilih strategi diskon yang valid dan menolak mode asing', () => {
    assert.equal(jalankanStrategi('DISKON10', 200000), 180000);
    assert.equal(jalankanStrategi('GRATIS', 200000), null);
  });
});
