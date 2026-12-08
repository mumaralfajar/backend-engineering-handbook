import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ruteEvent } from '../src/event-router-cli.ts';

describe('latihan-4 event router CLI', () => {
  it('merutekan template literal event valid atau mengembalikan null', () => {
    assert.deepEqual(ruteEvent('melati:BOOKING_BARU'), { target: 'ANTRIAN_MELATI_MASUK' });
    assert.equal(ruteEvent('asing:EVENT'), null);
  });
});
