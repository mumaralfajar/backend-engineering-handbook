// File: src/cli-generik.ts
import {
  adalahBookingVip,
  ambilProperti,
  deskripsiBooking,
  formatCatatanAman,
  GudangCache,
  hitungDurasiEfektif,
  type EkstrakIsi,
  type LayananTenant,
  type PembaruanLayananDto,
  type SnapshotBeku,
  type TarifPerTenant,
} from './generik-dan-null.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Generics & Null Safety TS ===');

// 1. Generic class + keyof function
const layanan: SnapshotBeku<LayananTenant> = {
  id: 'MLT-HAIR-01',
  nama: 'Creambath Lidah Buaya',
  hargaSen: 15_000_000 / 100,
  catatanKhusus: null,
};
const cache = new GudangCache<string, SnapshotBeku<LayananTenant>>();
cache.simpan(layanan.id, layanan);
const namaAmbil = ambilProperti(layanan, 'nama');
console.log(`Generic keyof=${namaAmbil} | Cache=${cache.ambil('MLT-HAIR-01')?.hargaSen ?? 0} sen`);

// 2. strictNullChecks: ?? menjaga nilai 0, sedangkan ?. + ?? menangani null berantai
console.log(`NullishCoalescing: nol=${hitungDurasiEfektif(0, 45)} | null=${hitungDurasiEfektif(null, 45)}`);
console.log(`CatatanAman=${formatCatatanAman(layanan)}`);

// 3. Type guard 'is' + unknown + switch exhaustiveness 'never'
const payloadAsing: unknown = {
  jenis: 'VIP',
  pelanggan: 'Tari Kusuma',
  ruangPrivat: 'Suite Anggrek',
  bonusMinuman: null,
};
if (adalahBookingVip(payloadAsing)) {
  console.log(`TypeGuard=${deskripsiBooking(payloadAsing)}`);
}

// 4. Utility types (Partial/Record) + Conditional type (EkstrakIsi)
const patchDto: PembaruanLayananDto = { hargaSen: 175_000 };
const tarifDasar: TarifPerTenant = {
  'salon-melati-rekaan': patchDto.hargaSen ?? 150_000,
  'studio-senja-rekaan': 250_000,
};
const contohItem: EkstrakIsi<readonly string[]> = 'SESI_19_00';
console.log(
  `UtilityMappedCond: Melati=${tarifDasar['salon-melati-rekaan']} | Senja=${tarifDasar['studio-senja-rekaan']} | Cond=${contohItem}`,
);
