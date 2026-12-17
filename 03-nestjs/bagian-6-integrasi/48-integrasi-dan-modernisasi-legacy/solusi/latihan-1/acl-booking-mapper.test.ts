import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

interface LegacyInput {
  nominal_rp: string;
  tgl_jam: string;
  kode_status: 0 | 1 | 9;
}

function mapLegacyToDomain(input: LegacyInput) {
  const amountIdr = Number.parseInt(input.nominal_rp.replace(/[^0-9]/g, ''), 10);
  const [datePart, timePart] = input.tgl_jam.split(' ');
  const [dd, mm, yyyy] = datePart.split('/');
  const startsAtUtc = new Date(`${yyyy}-${mm}-${dd}T${timePart}:00+07:00`).toISOString();
  const statusMap = { 0: 'PENDING', 1: 'CONFIRMED', 9: 'CANCELLED' } as const;
  return { amountIdr, startsAtUtc, status: statusMap[input.kode_status] };
}

describe('Latihan 1 — ACL Booking Mapper', () => {
  it('mengonversi nominal rupiah, tanggal WIB, dan kode status numerik ke model domain', () => {
    const result = mapLegacyToDomain({
      nominal_rp: 'Rp 85.000',
      tgl_jam: '17/08/2026 10:00',
      kode_status: 1,
    });
    assert.deepEqual(result, {
      amountIdr: 85000,
      startsAtUtc: '2026-08-17T03:00:00.000Z',
      status: 'CONFIRMED',
    });
  });
});
