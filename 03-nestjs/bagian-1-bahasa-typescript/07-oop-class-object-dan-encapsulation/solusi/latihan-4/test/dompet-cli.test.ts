import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AkunCli } from '../src/dompet-cli.ts';

describe('latihan-4 dompet-cli', () => {
  it('menolak saldo awal negatif dan menjaga nilai sah', () => {
    const a = new AkunCli('snj-01', 1000);
    assert.equal(a.kode, 'SNJ-01');
    assert.equal(a.saldoSen, 1000);
    assert.throws(() => new AkunCli('SNJ-01', -1), RangeError);
  });
});
