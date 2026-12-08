// File: src/cli-format.ts
import {
  analisisTeksLayanan,
  cekSlotTerlambat,
  demoPresisiUang,
  formatDanKonversiZonaWaktu,
  parseKodeBooking,
} from './format-waktu-uang.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — String, Waktu, Angka & Uang ===');

const hasilString = analisisTeksLayanan('  melati-vip  ', 42);
console.log(
  `Invoice=${hasilString.kodeInvoice} | NFC==NFD:${hasilString.nfcEqualNfd} | UTF-16=${hasilString.panjangUtf16} vs Grafem=${hasilString.panjangGrafem}`,
);

const hasilUang = demoPresisiUang(125_000_050n); // Rp 1.250.000,50 dalam sen
console.log(
  `0.1+0.2=${hasilUang.hasilFloatRaw} (==0.3:${hasilUang.floatBiasaSama}) | PPN sen=${hasilUang.ppnSenRoundHalfUp} | Total=${hasilUang.formatIdr}`,
);

const hasilWaktu = formatDanKonversiZonaWaktu('2026-08-17T03:30:00Z');
console.log(
  `Date(2026,7,17) bulan ke=${hasilWaktu.dateBulanKetujuh} | Intl WIB=${hasilWaktu.formatIntlWib}`,
);
console.log(
  `Temporal -> WIB=${hasilWaktu.temporalWib} | WITA=${hasilWaktu.temporalWita} | WIT=${hasilWaktu.temporalWit}`,
);

const hasilTelat = cekSlotTerlambat('2026-08-16', () => Temporal.Instant.from('2026-08-17T03:30:00Z'));
console.log(`Clock uji hariIniWib=${hasilTelat.hariIniWib}, melewatiBatas=${hasilTelat.melewatiBatas}`);

const validBooking = parseKodeBooking('BK-MLT-202608-0042');
const invalidBooking = parseKodeBooking('BK-XXX-2026');
console.log(
  `Regex sah=${validBooking.valid} (${validBooking.tenant}/${validBooking.periode}) | invalid=${invalidBooking.valid}`,
);
