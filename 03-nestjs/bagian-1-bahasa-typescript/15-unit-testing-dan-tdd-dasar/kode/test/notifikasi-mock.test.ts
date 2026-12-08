// File: test/notifikasi-mock.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockKirimNotif } = vi.hoisted(() => ({
  mockKirimNotif: vi.fn(() => true),
}));

vi.mock('../src/notifikasi-gateway.ts', () => ({
  kirimNotifBooking: mockKirimNotif,
}));

import { prosesCheckoutBooking } from '../src/layanan-booking.ts';

describe('prosesCheckoutBooking dengan vi.mock modul ES', () => {
  beforeEach(() => {
    mockKirimNotif.mockClear();
  });

  it('memanggil fungsi modul gateway yang di-mock lewat vi.mock', () => {
    // Arrange
    const katalog = { ambilPersenDiskon: () => 0 };

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-VIP',
        merek: 'studio-senja-rekaan',
        kodeVoucher: 'NONE',
        subtotalSen: 250_000_00,
      },
      katalog,
      { jamUtcSekarang: () => 6 },
    );

    // Assert
    expect(hasil).toEqual({ totalSen: 250_000_00, notifTerkirim: true });
    expect(mockKirimNotif).toHaveBeenCalledWith('PLG-VIP', 250_000_00);
  });
});
