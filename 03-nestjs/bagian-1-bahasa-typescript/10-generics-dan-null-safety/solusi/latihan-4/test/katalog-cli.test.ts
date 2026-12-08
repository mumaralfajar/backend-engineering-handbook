import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cariTarifSen } from '../src/katalog-cli.ts';

describe('latihan-4 katalog CLI null-safe', () => {
  it('mengembalikan tarif valid atau null untuk kode asing', () => {
    assert.equal(cariTarifSen('MLT-CUT'), 125_000);
    assert.equal(cariTarifSen('UNKNOWN'), null);
    assert.equal(cariTarifSen(undefined), null);
  });
});
