// File: src/layanan-booking.ts
import { kirimNotifBooking } from './notifikasi-gateway.ts';

export interface KatalogVoucher {
  ambilPersenDiskon(kodeVoucher: string): number;
}

export interface PesananBookingInput {
  readonly idPelanggan: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly kodeVoucher: string;
  readonly subtotalSen: number;
}

export interface JamSistem {
  jamUtcSekarang(): number;
}

export const jamUtcStandar: JamSistem = {
  jamUtcSekarang: () => new Date().getUTCHours(),
};

export function prosesCheckoutBooking(
  input: PesananBookingInput,
  katalog: KatalogVoucher,
  jam: JamSistem = jamUtcStandar,
): { totalSen: number; notifTerkirim: boolean } {
  if (!Number.isInteger(input.subtotalSen) || input.subtotalSen < 0) {
    throw new RangeError('Subtotal sen harus integer non-negatif.');
  }

  const jamUtc = jam.jamUtcSekarang();
  if (jamUtc < 2 || jamUtc >= 14) {
    throw new Error('Pemesanan online hanya diproses pukul 09:00-21:00 WIB.');
  }

  const diskonPersen = katalog.ambilPersenDiskon(input.kodeVoucher);
  const potonganSen = Math.round((input.subtotalSen * diskonPersen) / 100);
  const totalSen = input.subtotalSen - potonganSen;
  const notifTerkirim = kirimNotifBooking(input.idPelanggan, totalSen);

  return { totalSen, notifTerkirim };
}
