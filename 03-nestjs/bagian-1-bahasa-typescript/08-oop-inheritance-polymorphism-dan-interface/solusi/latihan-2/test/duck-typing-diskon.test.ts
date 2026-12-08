import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PromoPersen, terapkanPromo, type AturanPromo } from '../src/duck-typing-diskon.ts';

describe('latihan-2 duck-typing-diskon', () => {
  it('menerima baik class implements maupun plain object literal', () => {
    const literalDuck: AturanPromo = { potong: () => 25_000_00 };
    assert.equal(terapkanPromo(150_000_00, literalDuck), 125_000_00);
    assert.equal(terapkanPromo(150_000_00, new PromoPersen(10)), 135_000_00);
  });
});
