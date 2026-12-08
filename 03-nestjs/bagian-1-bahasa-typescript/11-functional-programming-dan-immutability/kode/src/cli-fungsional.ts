// File: src/cli-fungsional.ts
import {
  bekukanKonfigDalam,
  buatFilterHargaMin,
  hitungTotalFilterSen,
  pipe2,
  tambahTagNonDestruktif,
  terapkanDiskonCurry,
  type LayananBooking,
} from './fungsional-immutability.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Functional & Immutability TS ===');

const katalogAwal: readonly LayananBooking[] = [
  { id: 'MLT-1', tenant: 'salon-melati-rekaan', hargaSen: 150_000, durasiMenit: 60, tag: ['rambut'] },
  { id: 'MLT-2', tenant: 'salon-melati-rekaan', hargaSen: 80_000, durasiMenit: 30, tag: ['kuku'] },
  { id: 'SNJ-1', tenant: 'studio-senja-rekaan', hargaSen: 350_000, durasiMenit: 90, tag: ['foto'] },
];

// 1. Higher-order filter + map/filter/reduce pure
const minimalSeratusRibu = buatFilterHargaMin(100_000);
const totalSen = hitungTotalFilterSen(katalogAwal, minimalSeratusRibu);
console.log(`MapFilterReduce: totalHarga>=100k=${totalSen} sen`);

// 2. Non-destructive spread + Object.freeze runtime check
const sebelum = katalogAwal[0];
const sesudah = tambahTagNonDestruktif(sebelum, 'favorit');
const konfigBeku = bekukanKonfigDalam('salon-melati-rekaan', ['BOOKING_VIP', 'REMINDER_WA']);
console.log(
  `ImmutableSpread: asal=${sebelum.tag.length} tag | baru=${sesudah.tag.length} tag | frozen=${Object.isFrozen(konfigBeku) && Object.isFrozen(konfigBeku.kodeFitur)}`,
);

// 3. Currying + Composition pipe2
const diskonMember10 = terapkanDiskonCurry(10);
const tambahBiayaAdmin = (sen: number) => sen + 5_000;
const hitungHargaFinal = pipe2(diskonMember10, tambahBiayaAdmin);
console.log(`CurryPipe: 200000 -> ${hitungHargaFinal(200_000)} sen`);
