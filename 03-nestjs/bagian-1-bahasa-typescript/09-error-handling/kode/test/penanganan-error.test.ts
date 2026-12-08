// File: test/penanganan-error.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BookingDomainError,
  buatKoneksiAsync,
  buatKunciBookingSync,
  ekstrakPesanError,
  pesanSlotLayanan,
  prosesBatchWebhook,
} from '../src/penanganan-error.ts';

describe('penanganan-error Modul 09', () => {
  it('ekstrakPesanError memformat custom error beserta cause berantai', () => {
    const err = new BookingDomainError('E_TEST', 'Gagal test', new RangeError('Diluar batas'));
    assert.equal(ekstrakPesanError(err), '[E_TEST] Gagal test <- Diluar batas');
    assert.equal(ekstrakPesanError('teks mentah'), 'Non-Error dilempar: teks mentah');
  });

  it('using dan await using melepaskan resource deterministik saat error terjadi', async () => {
    const syncLog: string[] = [];
    assert.throws(() => {
      using k = buatKunciBookingSync('S1', syncLog);
      k.catat('A');
      throw new Error('boom');
    }, /boom/);
    assert.deepEqual(syncLog, ['ACQUIRE_SYNC:S1', 'WORK:A', 'RELEASE_SYNC:S1']);

    const asyncLog: string[] = [];
    {
      await using a = buatKoneksiAsync('C1', asyncLog);
      await a.kirimAsync('PING');
    }
    assert.deepEqual(asyncLog, ['OPEN_ASYNC:C1', 'SEND_ASYNC:PING', 'CLOSE_ASYNC:C1']);
  });

  it('pesanSlotLayanan mengembalikan Result sukses dan gagal secara type-safe', async () => {
    const ok = pesanSlotLayanan(3, 45);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.nilai.sisaBaru, 2);

    const err = pesanSlotLayanan(0, 45);
    assert.equal(err.ok, false);
    if (!err.ok) assert.equal(err.error.kode, 'SLOT_PENUH');

    const batch = await prosesBatchWebhook(['OK-1', 'ERR-1']);
    assert.deepEqual(batch, { sukses: 1, gagal: 1 });
  });
});
