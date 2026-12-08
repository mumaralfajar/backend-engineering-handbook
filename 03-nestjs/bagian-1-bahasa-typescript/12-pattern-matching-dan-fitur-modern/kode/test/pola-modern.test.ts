// File: test/pola-modern.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adalahEventBooking,
  assertNominalPositif,
  formatRingkasanEvent,
  KONFIG_TENANT,
  type EventPlatform,
} from '../src/pola-modern.ts';

describe('pola-modern Modul 12', () => {
  it('assertNominalPositif melempar RangeError bila bukan angka positif', () => {
    const valid: unknown = 50_000;
    assertNominalPositif(valid);
    assert.equal(valid + 10_000, 60_000);

    assert.throws(() => assertNominalPositif(-5), RangeError);
    assert.throws(() => assertNominalPositif('50000'), RangeError);
  });

  it('satisfies menjaga nilai literal dan discriminated union + type guard aman', () => {
    const notif: 'EMAIL' = KONFIG_TENANT['studio-senja-rekaan'].jalurNotif;
    assert.equal(notif, 'EMAIL');

    const batal: unknown = {
      tipe: 'SLOT_DIBATALKAN',
      eventKey: 'studio-senja-rekaan:BOOKING_BATAL',
      alasan: 'Reschedule',
    } satisfies EventPlatform;
    assert.equal(adalahEventBooking(batal), true);
    if (adalahEventBooking(batal)) {
      assert.equal(
        formatRingkasanEvent(batal),
        'BATAL[studio-senja-rekaan:BOOKING_BATAL]:Reschedule',
      );
    }
  });
});
