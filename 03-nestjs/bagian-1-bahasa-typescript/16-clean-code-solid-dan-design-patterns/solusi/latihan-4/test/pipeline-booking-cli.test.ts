import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { jalankanGuardChain } from '../src/pipeline-booking-cli.ts';

describe('Latihan 4 · Guard Chain of Responsibility CLI', () => {
  it('meloloskan token JWT & tenant terdaftar serta menolak token buruk', () => {
    assert.deepEqual(
      jalankanGuardChain({ token: 'JWT-ABC', tenant: 'salon-melati-rekaan' }),
      { ok: true, pesan: 'LOLOS_PIPELINE | tenant=salon-melati-rekaan' },
    );
    assert.equal(jalankanGuardChain({ token: 'X', tenant: 'salon-melati-rekaan' }).ok, false);
  });
});
