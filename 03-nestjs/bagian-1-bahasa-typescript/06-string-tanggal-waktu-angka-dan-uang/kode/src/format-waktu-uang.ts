// File: src/format-waktu-uang.ts
const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const tanggalWibFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

// 1. String normalization, padStart, code-unit length vs grapheme length
export function analisisTeksLayanan(inputKotor: string, nomorUrut: number): {
  readonly kodeInvoice: string;
  readonly nfcEqualNfd: boolean;
  readonly panjangUtf16: number;
  readonly panjangGrafem: number;
} {
  const bersih = inputKotor.trim();
  const urutPad = String(nomorUrut).padStart(4, '0');
  const kodeInvoice = `SLN-${bersih.slice(0, 3).toUpperCase()}-${urutPad}`;

  const nfc = 'e\u0301'.normalize('NFC');
  const nfd = '\u00e9'.normalize('NFD');
  const segmenter = new Intl.Segmenter('id-ID', { granularity: 'grapheme' });
  const contohTeks = 'Café\u{1F487}';
  const grafem = [...segmenter.segment(contohTeks)].length;

  return {
    kodeInvoice,
    nfcEqualNfd: nfc === nfd,
    panjangUtf16: contohTeks.length,
    panjangGrafem: grafem,
  };
}

// 2. Jebakan floating-point IEEE 754 vs minor unit sen & bigint PPN
export function demoPresisiUang(dppSen: bigint): {
  readonly floatBiasaSama: boolean;
  readonly hasilFloatRaw: number;
  readonly ppnSenRoundHalfUp: bigint;
  readonly totalTagihanSen: bigint;
  readonly formatIdr: string;
} {
  const floatBiasa = 0.1 + 0.2;
  const ppnHalfUp = (dppSen * 11n + 50n) / 100n;
  const totalSen = dppSen + ppnHalfUp;
  const rupiahBulat = Number((totalSen + 50n) / 100n);

  return {
    floatBiasaSama: floatBiasa === 0.3,
    hasilFloatRaw: floatBiasa,
    ppnSenRoundHalfUp: ppnHalfUp,
    totalTagihanSen: totalSen,
    formatIdr: rupiahFormatter.format(rupiahBulat),
  };
}

// 3. Date bug 0-indexed month vs Temporal API + Intl Asia/Jakarta
export function formatDanKonversiZonaWaktu(isoUtc: string): {
  readonly dateBulanKetujuh: number;
  readonly formatIntlWib: string;
  readonly temporalWib: string;
  readonly temporalWita: string;
  readonly temporalWit: string;
} {
  const jebakanDate = new Date(2026, 7, 17); // angka 7 berarti Agustus, bukan Juli!
  const momenDate = new Date(isoUtc);
  const inst = Temporal.Instant.from(isoUtc);

  return {
    dateBulanKetujuh: jebakanDate.getMonth() + 1,
    formatIntlWib: tanggalWibFormatter.format(momenDate),
    temporalWib: inst.toZonedDateTimeISO('Asia/Jakarta').toString(),
    temporalWita: inst.toZonedDateTimeISO('Asia/Makassar').toString(),
    temporalWit: inst.toZonedDateTimeISO('Asia/Jayapura').toString(),
  };
}

// 4. Clock terinjeksi (testable) memakai Temporal
export function cekSlotTerlambat(
  tanggalBatasIso: string,
  sekarangUtc: () => Temporal.Instant,
): {
  readonly hariIniWib: string;
  readonly melewatiBatas: boolean;
} {
  const wib = sekarangUtc().toZonedDateTimeISO('Asia/Jakarta');
  const hariIni = wib.toPlainDate().toString();
  return {
    hariIniWib: hariIni,
    melewatiBatas: hariIni > tanggalBatasIso,
  };
}

// 5. Regex tanpa /g stateful untuk validasi + named capture groups
const POLA_BOOKING = /^BK-(?<tenant>MLT|SNJ)-(?<periode>\d{6})-(?<urut>\d{4})$/;

export function parseKodeBooking(kode: string): {
  readonly valid: boolean;
  readonly tenant?: string;
  readonly periode?: string;
  readonly urut?: string;
} {
  const m = POLA_BOOKING.exec(kode);
  if (!m?.groups) {
    return { valid: false };
  }
  return {
    valid: true,
    tenant: m.groups.tenant,
    periode: m.groups.periode,
    urut: m.groups.urut,
  };
}
