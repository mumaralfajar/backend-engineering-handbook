import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buatPersenPotongan,
  compose2,
  tambahOpsiBeku,
} from '../src/immutability-curry-pipe.ts';

describe('latihan-3 immutability, currying & compose2', () => {
  it('membekukan nested array dan merangkai fungsi secara murni', () => {
    const awal = { nama: 'Spa', opsi: ['A'] };
    const baru = tambahOpsiBeku(awal, 'B');
    assert.deepEqual(awal.opsi, ['A']);
    assert.deepEqual(baru.opsi, ['A', 'B']);
    assert.equal(Object.isFrozen(baru.opsi), true);

    const f = compose2((x: number) => x + 5_000, buatPersenPotongan(10));
    assert.equal(f(100_000), 95_000);
  });
});
