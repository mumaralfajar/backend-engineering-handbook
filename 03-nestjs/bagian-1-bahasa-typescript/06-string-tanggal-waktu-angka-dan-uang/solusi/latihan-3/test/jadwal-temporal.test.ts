import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cekStatusStudioWib } from '../src/jadwal-temporal.ts';

describe('latihan-3 jadwal-temporal', () => {
  it('mengonversi Instant ke WIB dan WIT secara deterministik', () => {
    const res = cekStatusStudioWib(() => Temporal.Instant.from('2026-08-17T08:30:00Z'));
    assert.equal(res.waktuWib, '2026-08-17T15:30:00+07:00[Asia/Jakarta]');
    assert.equal(res.waktuWit, '2026-08-17T17:30:00+09:00[Asia/Jayapura]');
    assert.equal(res.masihJamKerja, true);
  });
});
