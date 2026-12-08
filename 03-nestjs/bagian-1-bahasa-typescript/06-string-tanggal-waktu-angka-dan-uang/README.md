<!-- status:draft -->
# Modul 06 · String, tanggal-waktu, angka & uang

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Menggunakan method string modern (`trim`, `slice`, `padStart`, `normalize`) serta memahami perbedaan panjang UTF-16 `.length` terhadap unit visual grafem `Intl.Segmenter` di Node.js 26 untuk data layanan **salon-melati-rekaan** dan **studio-senja-rekaan**.
2. Memformat angka, mata uang Rupiah, dan tanggal-waktu secara akurat dengan API standar [Intl](../../../05-lampiran/glosarium.md#intl) (`Intl.NumberFormat` dan `Intl.DateTimeFormat`) ber-[Locale](../../../05-lampiran/glosarium.md#locale) `'id-ID'` pada zona waktu `Asia/Jakarta`.
3. Menjelaskan mengapa tipe `number` IEEE 754 menghasilkan galat [floating-point](../../../05-lampiran/glosarium.md#floating-point) (`0.1 + 0.2 !== 0.3`) serta menerapkan perhitungan uang menggunakan satuan integer [minor unit](../../../05-lampiran/glosarium.md#minor-unit) (`sen`), [bigint](../../../05-lampiran/glosarium.md#bigint), atau library desimal secara sadar.
4. Menghindari jebakan desain object `Date` lama (bulan 0-indexed, mutabilitas, inkonsistensi parsing) dengan mengadopsi [Temporal API](../../../05-lampiran/glosarium.md#temporal-api) bawaan Node.js 26 dan pola injeksi clock teruji.
5. Menulis [Regex](../../../05-lampiran/glosarium.md#regex) dasar ber-named capture group secara aman bebas bug stateful `/g` maupun kerentanan [ReDoS](../../../05-lampiran/glosarium.md#redos).

---

## Konsep

JavaScript awalnya diciptakan untuk halaman web interaktif ringan, bukan untuk pembukuan transaksi finansial maupun penjadwalan slot lintas tiga zona waktu kepulauan. Warisan sejarah itu menyisakan tiga jebakan klasik yang masih kerap menjatuhkan developer backend TypeScript saat menulis layanan NestJS: tidak adanya tipe desimal basis-10 bawaan (hanya ada `number` 64-bit IEEE 754 `double` plus `bigint`), object `Date` peninggalan 1995 yang bulan Januari-nya bernilai `0` dan method `.setHours()`-nya mengubah objek di tempat, serta perilaku pemformatan string/regex berbasis kode unit UTF-16. Untungnya, di era Node.js 26 dan TypeScript 7, Anda kini memiliki `Intl`, `bigint`, dan `Temporal` API native tepat di dalam standar bahasa tanpa perlu menumpuk ketergantungan eksternal berat sejak baris kode pertama.

### Analogi operasional salon-melati-rekaan dan studio-senja-rekaan

Bayangkan meja kasir dan sistem reservasi **salon-melati-rekaan** serta **studio-senja-rekaan**:

- **String UTF-16 vs Grafem** mirip membedakan jumlah blok ketikan mesin tik dengan jumlah huruf utuh di mata pelanggan. Emoji potongan rambut atau huruf beraksen seperti `'Café\u{1F487}'` terlihat terdiri dari 5 huruf visual oleh mata manusia, tetapi properti `.length` JavaScript menghitung `6` karena emoji memakan dua slot kode UTF-16 (surrogate pair). Memotong nama pelanggan memakai `.slice(0, 5)` di tengah-tengah emoji menghasilkan karakter rusak tak terbaca!
- **Minor unit `sen` / `bigint` vs `number` float** mirip menghitung uang tunai kasir memakai kepingan sen utuh (100 sen = Rp 1) di laci uang kertas dan koin. Ketika kasir menghitung `1 + 2`, hasilnya selalu `3` tanpa pernah muncul `3.0000000000000004` sen; sementara memakai pecahan mengambang biner `0.1 + 0.2` pasti meninggalkan residu desimal biner di buku kas akhir bulan.
- **`Date` lama vs `Temporal` API** mirip kalender meja lama yang bulan Desember-nya diberi label angka `11` dan tintanya bisa luntur dicoret siapa saja, berbanding arloji digital tersegel yang memisahkan secara tegas antara stempel waktu global [UTC](../../../05-lampiran/glosarium.md#utc) (`Temporal.Instant`), jadwal lokal terikat zona wilayah (`Temporal.ZonedDateTime`), dan tanggal kalender murni (`Temporal.PlainDate`).

### String dan method dasarnya: trim, slice, padStart, normalize, dan grafem

Di JavaScript/TypeScript, `string` bersifat sepenuhnya **immutable**: seluruh method manipulasi mengembalikan string baru tanpa mengubah string asal:

- **`.trim()` / `.trimStart()` / `.trimEnd()`**: membersihkan spasi berlebih dari input pengguna (seperti `'  melati-vip  '`) sebelum validasi regex atau pencarian SKU dijalankan.
- **`.slice(start, end)`**: mengekstrak potongan teks secara aman (berbeda dengan `.substr` yang sudah deprecated karena membingungkan argumen panjang vs posisi akhir).
- **`.padStart(4, '0')` / `.padEnd(...)`**: menambahkan nol di depan nomor urut faktur atau booking (`42` menjadi `'0042'`) agar kode dokumen berpanjang seragam `SLN-MEL-0042` dan terurut rapi saat sorting teks.
- **`.normalize('NFC')`**: menyamakan representasi karakter beraksen Unicode. Sebagai contoh, karakter `'é'` dapat ditulis dalam satu titik kode gabungan (`'\u00e9'`, NFC) atau dua titik kode terpisah `'e'` diikuti tanda aksen kombinasi (`'e\u0301'`, NFD). Tanpa `.normalize('NFC')`, perbandingan `'\u00e9' === 'e\u0301'` bernilai **`false`** meskipun tampak identik di layar! Selalu normalkan string input pengguna ke bentuk NFC sebelum membandingkan atau menyimpan ke kolom unik database.
- **`Intl.Segmenter`**: saat Anda perlu memvalidasi panjang karakter nama tampilan UI (misalnya batas maksimum 30 karakter visual agar tidak memecah emoji multi-codepoint di tengah surrogate pair), gunakan `new Intl.Segmenter('id-ID', { granularity: 'grapheme' })` daripada `.length` mentah.

### Intl.NumberFormat dan Intl.DateTimeFormat dengan locale id-ID

Alih-alih menggabungkan string manual dengan `.toFixed(2).replace('.', ',')` yang rapuh terhadap angka ribuan maupun simbol mata uang, standar ECMAScript modern menyediakan objek pemformatan [Intl](../../../05-lampiran/glosarium.md#intl) bertenaga engine ICU penuh langsung di dalam Node.js 26:

1. **`Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 })`**: otomatis menyematkan simbol `Rp` dan memisahkan ribuan dengan titik (`Rp 1.387.501`). Simpan instance formatter sebagai konstanta modul (`const rupiahFormatter = new Intl.NumberFormat(...)`) agar tidak berulang kali mengompilasi aturan locale ICU di setiap request HTTP. Perhatikan pula bahwa implementasi ICU modern memakai spasi tak terputus (`\u00a0`) di antara `"Rp"` dan angkanya supaya `"Rp"` dan `"1.387.501"` tidak terpisah ke baris berbeda di halaman web maupun faktur PDF!
2. **`Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ... })`**: memformat timestamp UTC (seperti `'2026-08-17T03:30:00Z'`) langsung menjadi string lokal Indonesia yang benar (`'17 Agu 2026, 10.30'`) tanpa mengubah objek waktu sumber atau tergantung setting timezone komputer OS Linux server.

### Jebakan floating-point dan uang dalam minor unit, bigint, serta library desimal

Seluruh bilangan bertipe `number` di JavaScript/TypeScript direpresentasikan memakai format 64-bit IEEE 754 **double-precision floating-point** yang memiliki presisi sekitar 15–17 digit desimal dalam basis 2. Sama seperti di `double` C# maupun Java, basis 2 tidak mampu mewakili pecahan desimal `0.1` (`1/10`) dan `0.2` (`1/5`) secara eksak, sehingga:

- `0.1 + 0.2 === 0.3` menghasilkan **`false`** (nilai nyatanya `0.30000000000000004`).
- Memanggil `Math.round(1.005 * 100) / 100` menghasilkan **`1`** daripada `1.01`, karena representasi biner `1.005 * 100` sedikit di bawah `100.5` (`100.49999999999999`)!

Untuk mengatasinya secara tuntas di backend NestJS tanpa error akuntansi, Anda punya tiga strategi utama yang dipilih sesuai tingkat kerumitan kalkulasi finansial proyek Anda:

| Pendekatan penyimpanan & hitung | Tipe di TypeScript | Kapan dipilih | Kelebihan & batasan |
| :--- | :--- | :--- | :--- |
| Integer minor unit `sen` | `number` (maksimum `Number.MAX_SAFE_INTEGER`) | Harga barang & booking standar tanpa operasi bunga majemuk dalam | Nol ketergantungan eksternal, super cepat, aman s/d Rp 90 triliun sen (~900 miliar rupiah? Tepatnya `9e15` sen = Rp 90 triliun!); hindari operasi desimal mentah |
| Integer minor unit skala besar | `bigint` (misalnya `125_000_050n`) | Hitung pajak persentase, split alokasi tagihan, nominal transaksi triliunan | Presisi integer eksak tak terbatas, tetapi pembagian bulat `/` membuang sisa sehingga pembulatan `half-up` harus ditulis eksplisit (`(dpp * 11n + 50n) / 100n`) dan `JSON.stringify` perlu serialisasi ke `string` |
| Library desimal arbitrari (`decimal.js`, `big.js`, `dinero.js`) | Class `Decimal` / `Dinero` | Akuntansi multi-mata uang asing dengan 4–8 desimal, pembulatan `HALF_EVEN` kompleks, atau portofolio investasi | API pembulatan kaya mirip `BigDecimal` Java, cocok ketika aturan finansial melampaui aritmetika sen sederhana |

Perhatikan cara pembulatan half-up eksak memakai `bigint` pada perhitungan PPN 11% atas DPP `Rp 1.250.000,50` (`125_000_050n` sen): hasil matematis tepat `125_000_050 * 11 / 100` bernilai `13_750_005,50` sen. Dengan menambahkan setengah penyebut (`+ 50n`) sebelum pembagian integer `/ 100n`, ekspresi `(dppSen * 11n + 50n) / 100n` menghasilkan tepat `13_750_006n` sen tanpa sekalipun menyentuh floating-point biner!

> [!WARNING]
> **Jebakan:** Di JavaScript/TypeScript, `JSON.stringify({ totalSen: 138750056n })` langsung melempar **`TypeError: Do not know how to serialize a BigInt`**! Untuk payload API JSON NestJS maupun database PostgreSQL, serialisasikan `bigint` menjadi string numerik terdefinisi (misalnya `totalSen.toString()`), sedangkan tipe DTO publik yang aman untuk integer normal di bawah `2^53 - 1` (`Number.MAX_SAFE_INTEGER` = `9_007_199_254_740_991`) dapat dikirim sebagai integer JSON atau string nominal desimal `"1387500.56"`.

### Date dan masalahnya, Temporal API, date-fns, serta zona waktu

Objek `Date` bawaan JavaScript diwarisi dari kelas `java.util.Date` tahun 1995 dan menyandang sejumlah jebakan yang sudah lama dikutuk oleh komunitas web:

1. **Bulan dimulai dari `0` (0-indexed)**: `new Date(2026, 7, 17)` artinya **17 Agustus 2026**, bukan 17 Juli! Banyak bug jadwal bulanan muncul ketika developer mengirim bulan ke constructor `Date` tanpa dikurangi 1 atau lupa menambah `+ 1` saat memanggil `.getMonth()`.
2. **Mutabilitas diam-diam**: memanggil `tanggal.setDate(tanggal.getDate() + 7)` memodifikasi instance `Date` asal secara langsung, mudah merusak state yang masih dirujuk variabel lain.
3. **Parsir teks tidak konsisten dan tergantung timezone lokal**: `new Date('2026-08-17')` di-parse sebagai midnight UTC (`07:00 WIB`), sedangkan `new Date('2026-08-17T00:00:00')` tanpa `Z` di-parse sebagai midnight waktu lokal server (`00:00 WIB`) — selisih 7 jam hanya gara-gara tidak ada huruf `Z`!
4. **Tidak ada representasi zona wilayah eksplisit**: `Date` hanya memegang epoch milidetik UTC internal dan memakai zona lokal OS untuk hampir seluruh getter seperti `.getHours()`.

Untungnya, sejak spesifikasi TC39 terbaru yang sudah aktif secara native di **Node.js 26**, hadir **`Temporal` API** yang immutable dan memisahkan konsep waktu secara jernih:

- **`Temporal.Instant`**: momen pasti dalam garis waktu UTC (`Temporal.Instant.from('2026-08-17T03:30:00Z')`). Selalu simpan timestamp API dan database memakai representasi ISO 8601 UTC (`...Z`).
- **`Temporal.ZonedDateTime`**: gabungan `Instant` dan pengidentifikasi [IANA timezone](../../../05-lampiran/glosarium.md#iana-timezone) (`inst.toZonedDateTimeISO('Asia/Jakarta')` -> `2026-08-17T10:30:00+07:00[Asia/Jakarta]`). Menghormati aturan wilayah WIB (`+07:00`), WITA (`+08:00`), dan WIT (`+09:00`) secara eksplisit tanpa ketergantungan pada timezone container Node.js.
- **`Temporal.PlainDate` / `Temporal.PlainTime`**: tanggal kalender murni (`2026-08-17`) atau jam dinding tanpa zona (`10:30`), cocok untuk tanggal jatuh tempo tagihan maupun jam buka studio.

Lalu bagaimana posisi library populer seperti **`date-fns`**? Pada codebase produksi yang masih harus mendukung runtime Node.js LTS lama (< 24) atau browser lawas sebelum `Temporal` merata, `date-fns` (`addDays`, `isAfter`) bersama ekstensi `@date-fns/tz` menjadi pilihan fungsional tree-shakable terpopuler di atas `Date` (membungkus `Date` dalam helper immutable murni tanpa memperluas prototype seperti `Moment.js` yang sudah usang). Sedangkan untuk target Node.js 26 ke atas seperti proyek NestJS di kurikulum ini, **`Temporal` API** bawaan langsung menggantikan peran dasar manipulasi kalender dan konversi IANA timezone tanpa menambah ukuran dependensi npm sedikit pun!

Untuk menjaga testability pada unit test dan integration test NestJS, bungkus sumber waktu sistem ke dalam fungsi atau provider yang dapat di-inject (misalnya parameter `sekarangUtc: () => Temporal.Instant`) agar skenario melewati batas hari atau batas jam tutup studio `21:00 WIB` tetap bisa diverifikasi seketika.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengizinkan `new Date()` atau `Temporal.Now.instant()` tersebar langsung di dalam fungsi domain maupun validator jadwal booking. Suntikkan penyedia waktu lewat NestJS Dependency Injection sehingga pengujian batas waktu cut-off, denda keterlambatan, dan perpindahan bulan tetap deterministik 100% di pipeline CI zona waktu mana pun.

### Regex dasar, jebakan flag /g, dan perlindungan ReDoS

Ekspresi reguler (`RegExp`) di JavaScript/TypeScript mendukung **named capture group** `(?<tenant>MLT|SNJ)` sejak ES2018 sehingga hasil pencocokan `.exec()` langsung dapat diakses melalui properti bernama jelas `m.groups.tenant` alih-alih indeks rapuh `m[1]`.

Ada dua bug regex paling khas di JavaScript yang wajib Anda kuasai sejak awal:

1. **Jebakan stateful flag global `/g` bersama `.test()`**: apabila Anda mendeklarasikan konstanta `/^BK-[A-Z]+$/g` memakai flag `g` lalu memanggil `pola.test('BK-MLT')` dua kali berturut-turut, panggilan pertama mengembalikan `true` dan menggeser properti internal `pola.lastIndex` dari `0` ke `6`. Panggilan kedua pada string identik **`'BK-MLT'`** langsung melanjutkan pencarian dari indeks ke-6 (akhir string) dan mengembalikan **`false`**! Untuk validasi boolean/ekstraksi tunggal terhadap satu input utuh, jangan pernah menaruh flag `/g`.
2. **Risiko memblokir event loop via [ReDoS](../../../05-lampiran/glosarium.md#redos)**: mesin regex V8 standar memakai algoritma backtracking. Pola ceroboh berisi pengulangan bersarang seperti `/^([a-z0-9]+)+$/` saat disodori string panjang `'aaaaaaaaaaaaaaaaaaaaaaaa!'` sanggup menghentikan **seluruh event loop tunggal Node.js** selama puluhan detik sehingga setiap request pelanggan lain ikut timeout! Pastikan pola validasi di backend linear tanpa nested quantifier ambigu, batasi panjang maksimum string input (misalnya `if (input.length > 100) return ...`) sebelum memanggil regex, atau pakai validator terstruktur saat validasi email/URL penuh.

> [!NOTE]
> **Yang baru di versi berikutnya:** Node.js 26 sudah mengaktifkan objek global **`Temporal`** langsung di V8 tanpa flag eksperimental lagi. Namun di sisi deklarasi kompilasi TypeScript, apabila proyek Anda masih memakai `"target": "es2024"` di `tsconfig.json`, file deklarasi tipe standar bawaan TypeScript (`lib.es2024.d.ts`) belum menyertakan tipe global `Temporal`. Menyediakan satu file deklarasi tipe ringkas `src/temporal.d.ts` di folder `src/` membuat `tsc --noEmit` berpemeriksaan ketat langsung mengenal penuh seluruh method `Temporal` yang berjalan native di Node.js 26.

---

## Praktik

Pada bagian ini kita membangun proyek TypeScript 7 pada direktori `kode/` dengan konfigurasi ketat (`strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) yang berjalan mulus langsung memakai type stripping Node.js 26.

File konfigurasi `kode/package.json` dan `kode/tsconfig.json`:

```json
{
  "name": "belajar-modul-06-format-waktu-uang",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-format.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

File `kode/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "test/**/*.ts"]
}
```

Agar `tsc --noEmit` mengenali API `Temporal` native Node.js 26 dengan ketik aman tanpa memakai `any`, tambahkan deklarasi tipe ambient pada file `kode/src/temporal.d.ts`:

```typescript
// Deklarasi tipe minimal untuk Temporal API bawaan Node.js 26
declare namespace Temporal {
  interface PlainDate {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    add(duration: { days?: number }): PlainDate;
    toString(): string;
  }

  interface ZonedDateTime {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly timeZoneId: string;
    toPlainDate(): PlainDate;
    toString(): string;
  }

  interface Instant {
    readonly epochMilliseconds: number;
    toZonedDateTimeISO(timeZone: string): ZonedDateTime;
    toString(): string;
  }

  const Instant: {
    from(isoString: string): Instant;
  };
}
```

Sekarang implementasi utama pada `src/format-waktu-uang.ts`, program CLI `src/cli-format.ts`, dan suite test `test/format-waktu-uang.test.ts`:

```typescript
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
```

```typescript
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
```

```typescript
// File: test/format-waktu-uang.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analisisTeksLayanan,
  cekSlotTerlambat,
  demoPresisiUang,
  formatDanKonversiZonaWaktu,
  parseKodeBooking,
} from '../src/format-waktu-uang.ts';

describe('format-waktu-uang Modul 06', () => {
  it('analisisTeksLayanan menjaga panjang grafem vs UTF-16 dan normalisasi NFC', () => {
    const res = analisisTeksLayanan('  senja ', 7);
    assert.equal(res.kodeInvoice, 'SLN-SEN-0007');
    assert.equal(res.nfcEqualNfd, false);
    assert.equal(res.panjangUtf16, 6);
    assert.equal(res.panjangGrafem, 5);
  });

  it('demoPresisiUang menghitung PPN bigint eksak dan membuktikan jebakan float', () => {
    const res = demoPresisiUang(125_000_050n);
    assert.equal(res.floatBiasaSama, false);
    assert.equal(res.ppnSenRoundHalfUp, 13_750_006n);
    assert.equal(res.totalTagihanSen, 138_750_056n);
  });

  it('formatDanKonversiZonaWaktu mengonversi Temporal UTC ke WIB, WITA, WIT', () => {
    const res = formatDanKonversiZonaWaktu('2026-08-17T03:30:00Z');
    assert.equal(res.dateBulanKetujuh, 8);
    assert.equal(res.temporalWib, '2026-08-17T10:30:00+07:00[Asia/Jakarta]');
    assert.equal(res.temporalWita, '2026-08-17T11:30:00+08:00[Asia/Makassar]');
    assert.equal(res.temporalWit, '2026-08-17T12:30:00+09:00[Asia/Jayapura]');
  });

  it('cekSlotTerlambat deterministik dengan clock terinjeksi', () => {
    const t = cekSlotTerlambat('2026-08-17', () => Temporal.Instant.from('2026-08-17T16:59:00Z'));
    assert.equal(t.hariIniWib, '2026-08-17');
    assert.equal(t.melewatiBatas, false);
  });

  it('parseKodeBooking memvalidasi format tanpa bug stateful regex /g', () => {
    const a = parseKodeBooking('BK-SNJ-202609-0015');
    const b = parseKodeBooking('BK-SNJ-202609-0015');
    assert.equal(a.valid, true);
    assert.equal(b.valid, true);
    assert.equal(a.tenant, 'SNJ');
    assert.equal(parseKodeBooking('SALAH').valid, false);
  });
});
```

Saat menjalankan `node .\kode\src\cli-format.ts` (atau memeriksa seluruh suite melalui `pwsh -NoProfile -File .\kode\uji.ps1`), output konsol yang tercetak adalah:

```text
=== salon-melati-rekaan & studio-senja-rekaan — String, Waktu, Angka & Uang ===
Invoice=SLN-MEL-0042 | NFC==NFD:false | UTF-16=6 vs Grafem=5
0.1+0.2=0.30000000000000004 (==0.3:false) | PPN sen=13750006 | Total=Rp 1.387.501
Date(2026,7,17) bulan ke=8 | Intl WIB=17 Agu 2026, 10.30
Temporal -> WIB=2026-08-17T10:30:00+07:00[Asia/Jakarta] | WITA=2026-08-17T11:30:00+08:00[Asia/Makassar] | WIT=2026-08-17T12:30:00+09:00[Asia/Jayapura]
Clock uji hariIniWib=2026-08-17, melewatiBatas=true
Regex sah=true (MLT/202608) | invalid=false
```

Hasil tersebut mengonfirmasi empat hal kritis sekaligus: teks `'Café\u{1F487}'` terbaca tepat `5` grafem oleh `Intl.Segmenter` bukannya `6` unit UTF-16, kalkulasi PPN 11% atas DPP `125.000.050` sen memakai `bigint` menghasilkan nominal tepat tanpa galat `0.30000000000000004`, `new Date(2026, 7, 17)` terbukti jatuh di bulan ke-`8` (Agustus), dan `Temporal.Instant` terkonversi rapi menuju `+07:00[Asia/Jakarta]`, `+08:00[Asia/Makassar]`, serta `+09:00[Asia/Jayapura]`.

---

## Konvensi & best practice production

1. **Simpan nominal uang dalam minor unit integer (`sen` memakai `number` atau `bigint`) atau gunakan library desimal tepercaya bila ada pembagian majemuk kompleks.** Jangan pernah menyimpan atau menjumlahkan harga Rupiah dengan angka pecahan `float` di JSON internal maupun di database.
2. **Inisialisasikan `Intl.NumberFormat` dan `Intl.DateTimeFormat` di scope modul satu kali lalu pakai ulang lintas request.** Pembuatan object formatter berulang kali di dalam loop ribuan entri mahal karena konstruktor membaca tabel aturan lokal ICU setiap saat.
3. **Normalkan string eksternal dengan `.trim().normalize('NFC')` sebelum pencocokan nama unik, tag, atau pembuatan hash kunci.** Mengabaikan normalisasi NFC vs NFD membuka bug duplikat samar atau gagal login pada input keyboard macOS vs Windows.
4. **Pilih `Temporal` API (`Instant`, `ZonedDateTime`, `PlainDate`) di Node.js 26 — atau `date-fns` bila menyasar runtime lama — serta selalu injeksikan penyedia waktu alih-alih memanggil `Date.now()` secara statis.** Jangan pernah mengirim `new Date()` lokal ke database maupun mempercayai input string tanggal tanpa offset zona yang jelas.
5. **Hindari flag `/g` pada `RegExp` validasi dan batasi panjang string sebelum `.exec()` / `.test()` untuk melindungi event loop tunggal Node.js dari ReDoS.** Manfaatkan named capture groups `(?<nama>...)` agar kode pemetaan regex tetap mudah dibaca saat direview.

---

## Kesalahan umum (anti-pattern)

1. **Menghitung diskon atau pajak persentase langsung menggunakan `number` float lalu membulatkannya dengan `Math.round`.** Kombinasi pecahan basis-2 seperti `1005 * 0.1` atau `0.1 + 0.2` diam-diam menggeser hasil satu sen lebih rendah atau menghasilkan `1.005` gagal naik menjadi `1.01`.

```typescript
// Pseudo-code (salah — floating-point drift dan pembulatan rawan geser 1 sen)
const totalHarga = 199000.1 + 100.2;
const pajak = Math.round(totalHarga * 0.11);
```

2. **Menaruh flag global `/g` pada konstanta regex yang dipakai berulang lewat `.test()`.** Panggilan pertama pada input valid mengembalikan `true` dan memajukan `lastIndex`, namun panggilan kedua pada input valid persis sama mengembalikan `false` secara acak di mata developer!

```typescript
// Pseudo-code (salah — flag /g memutasi lastIndex setiap .test() dipanggil)
const POLA_KODE = /^BK-(MLT|SNJ)-\d{4}$/g;
POLA_KODE.test('BK-MLT-0001'); // true (lastIndex kini 11)
POLA_KODE.test('BK-MLT-0001'); // false!
```

3. **Mengira `new Date('2026-08-17')` dan `new Date('2026-08-17T00:00:00')` menghasilkan timestamp identik.** Versi tanpa waktu dianggap tengah malam **UTC** (`07:00 WIB`), sedangkan versi dengan `T00:00:00` tanpa `Z` dianggap tengah malam **lokal OS** (`00:00 WIB` bila server disetel WIB, atau `00:00 UTC` bila container Kubernetes disetel UTC). Pakai `Temporal.Instant.from` berakhiran `Z` atau `Temporal.PlainDate.from` secara tegas.
4. **Mencoba serialisasi `JSON.stringify` terhadap object berisi `bigint` tanpa replacer atau konversi `.toString()`.** Endpoint controller NestJS seketika membuang HTTP `500 Internal Server Error` dengan pesan `Do not know how to serialize a BigInt`.
5. **Menggunakan `.slice()` atau `.length` langsung pada teks pengguna yang memuat emoji maupun karakter gabungan untuk pemotongan nama faktur PDF.** Memotong tepat di antara dua surrogate pair menghasilkan karakter pengganti rusak ``. Gunakan `Intl.Segmenter` dengan `granularity: 'grapheme'`.

---

## Di dunia nyata

Dalam arsitektur backend NestJS untuk **salon-melati-rekaan** (berlokasi utama di Jakarta WIB) dan **studio-senja-rekaan** (yang membuka cabang kemitraan hingga wilayah WITA serta WIT), seluruh slot reservasi disimpan di PostgreSQL sebagai `timestamptz` UTC sedangkan hari operasional tutup-buka jadwal disimpan terpisah sesuai pengidentifikasi IANA tenant masing-masing (`Asia/Jakarta` vs `Asia/Makassar`). Ketika aplikasi pengirim faktur dan pengingat WhatsApp berjalan di kontainer Linux bersetelan UTC, service hanya mengonversi timestamp `Temporal.Instant` memakai `.toZonedDateTimeISO(tenant.ianaTimeZone)` dan memformat teks tagihannya melalui `Intl.DateTimeFormat('id-ID', ...)` plus `Intl.NumberFormat('id-ID', ...)` — dengan cara ini pelanggan di Bali melihat jadwal WITA dan pelanggan di Jakarta melihat WIB secara akurat tanpa satu baris pun offset `+7 * 3600` yang dikodekan paksa (hardcoded).

Sementara itu, modul kasir mencatat tarif dan pajak PPN 11% dalam minor unit `sen` bertipe `bigint` agar penjumlahan ratusan transaksi promo dan split pembayaran tidak pernah menyimpang oleh error IEEE 754 `0.1 + 0.2`. Sebelum DTO respons JSON meninggalkan controller NestJS, mapper menormalkan nilai `sen` tersebut menjadi bilangan integer aman atau string desimal terukur, sehingga laporan tutup buku harian akunting dan catatan payment gateway cocok hingga ke digit sen terakhir.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk domain **salon-melati-rekaan** dan **studio-senja-rekaan**, kemudian verifikasi tipe TypeScript 7 dan unit test Node 26 via `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · String padStart, grafem Intl.Segmenter, dan Intl.NumberFormat id-ID

Buat modul `solusi/latihan-1/format-teks-id.ts` beserta test `format-teks-id.test.ts` yang men-trim input nama, menyusun kode berakhiran 4 digit nol (`padStart`), menghitung jumlah grafem visual via `Intl.Segmenter('id-ID', { granularity: 'grapheme' })`, serta memformat angka Rupiah menggunakan `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', ... })`.

- *Kriteria selesai:* Test untuk input `'  café\u{1F487} '` membuktikan `panjangGrafem === 5`, kode berakhiran `-0009`, dan rupiah di-format sebagai `250.000`.

### Latihan 2 · Minor unit sen dan bigint untuk perhitungan PPN 11% eksak

Buat modul `solusi/latihan-2/src/hitung-sen-bigint.ts` berisi fungsi `hitungTotalDenganPpnSen(dppSen: bigint, persenPajak: bigint)` yang memakai pembulatan half-up integer `(dppSen * persenPajak + 50n) / 100n` serta unit test yang sekaligus membuktikan `assert.notEqual(0.1 + 0.2, 0.3)`.

- *Kriteria selesai:* DPP `100_000_50n` dengan pajak `11n` menghasilkan `ppnSen === 11_000_06n` dan `totalSen === 111_000_56n`.

### Latihan 3 · Temporal API multi-zona Indonesia dan clock terinjeksi

Buat modul `solusi/latihan-3/src/jadwal-temporal.ts` (sertakan `src/temporal.d.ts` di folder `latihan-3/src/`) yang menerima penyedia waktu `sekarangUtc: () => Temporal.Instant`, mengonversi waktu ke `Asia/Jakarta` dan `Asia/Jayapura`, serta memeriksa apakah jam WIB masuk rentang kerja `09 <= hour < 18`.

- *Kriteria selesai:* Input mock `'2026-08-17T08:30:00Z'` menghasilkan WIB `15:30:00+07:00[Asia/Jakarta]`, WIT `17:30:00+09:00[Asia/Jayapura]`, dan `masihJamKerja === true`.

### Latihan 4 · Validator CLI RegExp named groups tanpa bug /g

Buat modul CLI `solusi/latihan-4/src/validasi-kode-cli.ts` yang memvalidasi pola `^BK-(?<tenant>MLT|SNJ)-(?<periode>\d{6})-(?<urut>\d{4})$` (aman diimpor unit test tanpa exit otomatis) dan mengembalikan exit code `2` saat dipanggil dari CLI dengan format kode salah.

- *Kriteria selesai:* Memanggil `node .\solusi\latihan-4\src\validasi-kode-cli.ts 'BK-SNJ-202609-0088'` mencetak `SAH tenant=SNJ periode=202609 urut=0088`, dan argumen `'KODE-SALAH'` mengembalikan exit code `2`.

---

## Ringkasan

- Gunakan **`.trim()`, `.padStart()`, `.normalize('NFC')`, dan `Intl.Segmenter`** agar manipulasi teks multibahasa/emoji bebas kerusakan surrogate pair maupun inkonsistensi Unicode.
- Format seluruh angka, Rupiah, dan waktu lokal melalui **`Intl.NumberFormat('id-ID')` dan `Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta' })`** yang diinisialisasikan sekali di level modul.
- Hindari kesalahan IEEE 754 `number` pada perhitungan finansial dengan menyimpan **minor unit `sen` / `bigint`** (atau memakai library desimal ketika butuh pembulatan perbankan kompleks).
- Ganti `Date` lama yang 0-indexed dan mutable dengan **`Temporal` API** (`Temporal.Instant`, `Temporal.ZonedDateTime`, `Temporal.PlainDate`) bawaan Node.js 26 serta suntikkan penyedia waktu di service agar mudah diuji.
- Selalu tuliskan **`RegExp` validasi tanpa flag `/g`** menggunakan named capture group dan batasi panjang input sebelum eksekusi untuk mencegah ReDoS.

---

## Referensi resmi

- [Intl.NumberFormat — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat)
- [Intl.DateTimeFormat & Intl.Segmenter (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl)
- [Temporal — Modern Date/Time API (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal)
- [Regular Expressions & Named Capture Groups (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions)
- [The Node.js Event Loop — Don't Block the Event Loop (Node.js Docs)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)

---

← [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) →
