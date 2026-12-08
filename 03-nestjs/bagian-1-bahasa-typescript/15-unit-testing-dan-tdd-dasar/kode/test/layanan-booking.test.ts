// File: test/layanan-booking.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type JamSistem,
  type KatalogVoucher,
  jamUtcStandar,
  prosesCheckoutBooking,
} from '../src/layanan-booking.ts';
import { kirimNotifBooking } from '../src/notifikasi-gateway.ts';

class FakeKatalogVoucher implements KatalogVoucher {
  readonly #peta: ReadonlyMap<string, number>;

  constructor(entri: readonly (readonly [string, number])[]) {
    this.#peta = new Map(entri);
  }

  ambilPersenDiskon(kodeVoucher: string): number {
    return this.#peta.get(kodeVoucher) ?? 0;
  }
}

describe('prosesCheckoutBooking (Vitest AAA + vi.fn + Fake + vi.spyOn)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('menghitung total setelah voucher stub via vi.fn()', () => {
    // Arrange
    const stubKatalog: KatalogVoucher = {
      ambilPersenDiskon: vi.fn((kode: string) => (kode === 'MELATI10' ? 10 : 0)),
    };
    const stubJam: JamSistem = { jamUtcSekarang: () => 5 }; // 12:00 WIB

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-101',
        merek: 'salon-melati-rekaan',
        kodeVoucher: 'MELATI10',
        subtotalSen: 200_000_00,
      },
      stubKatalog,
      stubJam,
    );

    // Assert
    expect(hasil.totalSen).toBe(180_000_00);
    expect(hasil.notifTerkirim).toBe(true);
    expect(stubKatalog.ambilPersenDiskon).toHaveBeenCalledTimes(1);
    expect(stubKatalog.ambilPersenDiskon).toHaveBeenCalledWith('MELATI10');
  });

  it.each([
    { kodeVoucher: 'SENJA20', subtotalSen: 300_000_00, harapanSen: 240_000_00 },
    { kodeVoucher: 'TIDAK_ADA', subtotalSen: 150_000_00, harapanSen: 150_000_00 },
  ])('memakai FakeKatalogVoucher untuk $kodeVoucher', ({ kodeVoucher, subtotalSen, harapanSen }) => {
    // Arrange
    const fakeKatalog = new FakeKatalogVoucher([['SENJA20', 20]]);
    const jamObj: JamSistem = { jamUtcSekarang: () => 4 };
    const spyJam = vi.spyOn(jamObj, 'jamUtcSekarang');

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-202',
        merek: 'studio-senja-rekaan',
        kodeVoucher,
        subtotalSen,
      },
      fakeKatalog,
      jamObj,
    );

    // Assert
    expect(hasil.totalSen).toBe(harapanSen);
    expect(spyJam).toHaveBeenCalledOnce();
  });

  it('melempar error di luar jam operasional atau saat subtotal negatif', () => {
    const fakeKatalog = new FakeKatalogVoucher([]);
    expect(() =>
      prosesCheckoutBooking(
        {
          idPelanggan: 'PLG-303',
          merek: 'salon-melati-rekaan',
          kodeVoucher: 'NONE',
          subtotalSen: 100_000_00,
        },
        fakeKatalog,
        { jamUtcSekarang: () => 18 },
      ),
    ).toThrow(/09:00-21:00/);

    expect(() =>
      prosesCheckoutBooking(
        {
          idPelanggan: 'PLG-303',
          merek: 'salon-melati-rekaan',
          kodeVoucher: 'NONE',
          subtotalSen: -1,
        },
        fakeKatalog,
        { jamUtcSekarang: () => 5 },
      ),
    ).toThrow(RangeError);
  });

  it('memvalidasi jamUtcStandar serta guard notifikasi gateway', () => {
    const jam = jamUtcStandar.jamUtcSekarang();
    expect(jam).toBeGreaterThanOrEqual(0);
    expect(jam).toBeLessThanOrEqual(23);
    expect(kirimNotifBooking('', 1000)).toBe(false);
  });
});
