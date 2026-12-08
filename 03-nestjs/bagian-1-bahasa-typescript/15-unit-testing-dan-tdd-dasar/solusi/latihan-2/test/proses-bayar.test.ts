import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockKirim } = vi.hoisted(() => ({
  mockKirim: vi.fn(() => true),
}));

vi.mock('../src/gateway-pembayaran.ts', () => ({
  kirimTagihanGateway: mockKirim,
}));

import { bayarPesanan } from '../src/proses-bayar.ts';

describe('Latihan 2 · vi.fn dan vi.mock', () => {
  beforeEach(() => {
    mockKirim.mockClear();
  });

  it('menggabungkan stub vi.fn dan mock gateway ES module', () => {
    const stubKebijakan = { biayaAdminSen: vi.fn(() => 2_500_00) };

    const hasil = bayarPesanan('ORD-99', 50_000_00, stubKebijakan);

    expect(hasil).toEqual({ totalTagihSen: 52_500_00, sukses: true });
    expect(stubKebijakan.biayaAdminSen).toHaveBeenCalledOnce();
    expect(mockKirim).toHaveBeenCalledWith('ORD-99', 52_500_00);
  });
});
