<!-- status:draft -->

# Modul 02 · Variabel, tipe data & operator

**Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memilih antara `const` dan `let` serta menjelaskan mengapa `var` JavaScript harus dihindari di codebase modern akibat hoisting dan function scope.
2. Menggunakan tujuh tipe primitif JavaScript (`string`, `number`, `boolean`, `bigint`, `undefined`, `null`, `symbol`) bersama anotasi tipe TypeScript, termasuk menerapkan bilangan bulat minor unit sen/`bigint` sebagai pengganti floating-point pada nilai uang.
3. Memahami aturan type inference TypeScript (`const` literal vs `let` melebar) dan membedakan peran `any`, `unknown`, serta `never` dalam validasi data eksternal yang aman.
4. Menggunakan operator perbandingan ketat (`===` vs jebakan type coercion `==`), pembagian integer eksplisit lewat `Math.trunc`, optional chaining (`?.`), serta nullish coalescing (`??` vs jebakan `||` pada nilai `0`).
5. Menyusun format keluaran menggunakan template literal (`Intl.NumberFormat` / `Intl.DateTimeFormat`) dan membaca masukan melalui `process.argv` maupun `node:readline/promises` secara aman pada terminal interaktif dan input pipa (`stdin`).

---

## Konsep

Ketika backend aplikasi penjadwalan **salon-melati-rekaan** atau **studio-senja-rekaan** menerima permintaan booking dari HTTP JSON maupun baris perintah, data tersebut melintasi batas antara dunia JavaScript yang longgar di runtime dan sistem tipe statis TypeScript sebelum kode dijalankan. Dua bug klasik paling mahal di Node.js/TypeScript berakar langsung dari kesalahpahaman terhadap variabel, tipe data, dan operator dasar: diskon `0%` yang tiba-tiba berubah menjadi default `10%` karena operator `||`, atau tarif potongan yang menjadi `Rp 127.500,00000000001` akibat representasi floating-point tipe `number`.

Memahami bagaimana V8 menyimpan tipe primitif JavaScript di balik sistem tipe TypeScript 7 menjadikan Anda kebal terhadap jebakan konversi diam-diam sekaligus siap merancang schema validasi ketat nanti saat memasuki NestJS.

### `const` vs `let` (dan mengapa menghindari `var`)

JavaScript memiliki tiga kata kunci deklarasi variabel (`const`, `let`, dan `var`), tetapi TypeScript backend modern hanya mengandalkan **`const`** dan **`let`**:

1. **`const` (pilihan utama 90% kasus):** Bersifat block-scoped (hanya hidup di dalam pasangan kurung kurawal `{ ... }` tempat ia dideklarasikan) dan mencegah re-assignment ulang nama variabel ke nilai baru. Sama seperti `final` referensi di Java, untuk tipe objek atau array, `const` melarang pengubahan binding variabel (`layanan = objekLain` ditolak), namun properti internal objek tetap bisa diubah kecuali ditandai `readonly` pada level TypeScript (atau dibekukan di runtime lewat `Object.freeze`).
2. **`let` (hanya bila nilai harus berubah):** Juga bersifat block-scoped, tetapi mengizinkan assignment ulang (seperti penghitung akumulator `let total = 0n;` di dalam loop atau variabel yang diisi ulang oleh branch kondisional).
3. **Mengapa `var` wajib dilarang:** `var` adalah warisan JavaScript prasejarah sebelum ES2015 yang bersifat **function-scoped** (bocor keluar dari blok `if` atau loop `for`) dan mengalami **hoisting**—deklarasinya ditarik ke bagian paling atas fungsi dengan nilai awal `undefined`, sehingga mengaksesnya sebelum baris deklarasi tidak memicu error melainkan menghasilkan `undefined` yang sulit dilacak, serta mengizinkan deklarasi ulang variabel bernama sama di scope yang sama.

### Tipe primitif JavaScript, anotasi TypeScript, dan uang integer sen / `bigint`

Seluruh nilai dasar di runtime V8 Node.js terdiri atas **tujuh tipe primitif** (semuanya immutable pada level nilai):

| Tipe JS / TS | Contoh nilai | Peran & catatan penting backend |
|---|---|---|
| `string` | `"Creambath Melati"` | Teks UTF-16 immutable untuk nama, kode layanan, slug tenant, timestamp ISO |
| `number` | `15_000_000`, `4.5` | Seluruh angka biasa di JS adalah IEEE 754 float 64-bit; batas aman integer adalah `Number.MAX_SAFE_INTEGER` (`9.007.199.254.740.991` ≈ `9 × 10^15`) |
| `boolean` | `true`, `false` | Flag logika murni (`AKTIF`/`NONAKTIF`) |
| `bigint` | `35_000_000n` | Bilangan bulat presisi tak terbatas di atas 53 bit; tidak boleh dicampur langsung dengan operator `+` terhadap `number` biasa |
| `undefined` | `undefined` | Properti atau argumen opsional yang belum diisi/tidak dikirim |
| `null` | `null` | Penanda eksplisit bahwa sebuah data memang sengaja kosong (misalnya dari kolom nullable PostgreSQL) |
| `symbol` | `Symbol("kunci")` | Pengenal unik internal (banyak dipakai oleh framework atau library DI, misalnya token injection di NestJS) |

Berbeda dengan C# yang menyediakan `decimal` dan Java yang memiliki `BigDecimal`, JavaScript dan TypeScript **tidak memiliki tipe desimal eksak bawaan untuk uang**. Anotasi `: number` milik TypeScript hanya memverifikasi bahwa nilainya angka saat kompilasi—di runtime V8 nilainya tetap disimpan sebagai floating-point biner IEEE 754 (atau **Smi** 31-bit secara internal untuk integer kecil yang belum meluap menjadi `HeapNumber`), sehingga `0.1 + 0.2` menghasilkan `0.30000000000000004`. Selain itu, begitu angka melampaui `Number.MAX_SAFE_INTEGER` (`9.007.199.254.740.991`), bilangan bulat berurutan tidak lagi dapat dibedakan di `number` (`9007199254740992 + 1 === 9007199254740992`).

Dua nilai ketiadaan data pada tabel di atas—`undefined` dan `null`—juga wajib dibedakan tegas saat merancang kontrak REST API maupun database. `undefined` menandakan field memang tidak hadir atau variabel belum diberi nilai (misalnya query parameter opsional tidak dikirim client), sedangkan `null` menandakan nilai sengaja dikosongkan atau disetel nihil (misalnya kolom nullable dari PostgreSQL). Di sisi pemeriksaan runtime, waspadai pula bug historis JavaScript sejak 1995 bahwa `typeof null` menghasilkan `"object"`, sehingga pengecekan nilai `null` selalu harus memakai perbandingan ketat `nilai === null` sebelum mengakses properti objek.

Karena keterbatasan presisi float tersebut, standar produksi di backend Node.js/TypeScript menetapkan agar seluruh harga, tarif jasa, DP, dan PPN disimpan dalam **bilangan bulat minor unit terkecil (sen)** bertipe `number` (atau `bigint` bila total akumulasi omzet korporasi berpotensi menembus `9 × 10^15` sen):

- Simpan `Rp 150.000` sebagai integer **`15_000_000` sen** (Rp 1 = 100 sen).
- Untuk menghindari munculnya angka pecahan floating-point saat membagi diskon persentase atau PPN (`(tarifSen * 11) / 100`), selalu bungkus hasil pembagian dengan **`Math.trunc(...)`** guna memotong sisa di bawah 1 sen menjadi integer bulat kembali, dan verifikasi setiap input angka dengan `Number.isSafeInteger(...)`.

> [!IMPORTANT]
> **Di production:** jangan pernah menyimpan atau menjumlahkan harga Rupiah dengan tipe pecahan desimal di JavaScript. Simpan dalam integer minor unit (sen) memakai `Number.isSafeInteger` + `Math.trunc`, atau pakai `bigint` (`0n`) ketika menjumlahkan akumulasi ledger bervolume tinggi.

### Type inference: `const` vs `let`, dan `any` vs `unknown` vs `never`

TypeScript menganalisis kode Anda dengan **type inference** otomatis sehingga Anda tidak perlu menulis `: string` atau `: number` pada setiap baris lokal:

- **Perbedaan inferensi `const`, `let`, dan `as const`:** Jika Anda menulis `const tarif = 150_000;`, TypeScript menyimpulkan tipenya secara sangat spesifik menjadi literal **`150000`** karena nilai primitif tersebut mustahil berubah. Sebaliknya, menulis `let tarif = 150_000;` membuat compiler memperlebar (**widen**) tipenya menjadi **`number`** agar dapat diisi angka lain. Perlu dicatat pula bahwa pada literal objek seperti `const opsi = { mode: "KETAT" };`, meskipun binding `opsi` adalah `const`, properti `opsi.mode` masih tetap diperlebar menjadi `string` umum karena properti objek JS bisa diubah; tambahkan `as const` di akhir literal objek bila Anda ingin mengunci propertinya sebagai `readonly` bertipe literal eksak `"KETAT"`.
- **Tiga tipe khusus di TypeScript (`any`, `unknown`, `never`) — pahami hierarki keamanannya:**

```mermaid
flowchart TD
    IN["Input Eksternal Mentah\n(process.argv / readline / JSON API)"] --> UNK["unknown\n(Tipe aman: wajib diperiksa dulu)"]
    IN -. anti-pattern .-> ANY["any\n(Mematikan Type Checker!)"]
    UNK --> CHECK{"Validasi typeof /\nNumber.isSafeInteger"}
    CHECK -- "Tipe cocok" --> SAFE["number / string\n(Aman dipakai berhitung)"]
    CHECK -- "Tipe tidak valid" --> ERR["throw TypeError / RangeError"]
    ERR --> NEV["never\n(Tidak pernah mengembalikan nilai normal)"]
```

1. **`any` (tombol mati lampu tipe):** Memakai `any` memberi izin mutlak untuk memanggil properti apa pun atau menjumlahkan teks dengan angka tanpa pernah ditegur `tsc`. Sekali nilai `any` masuk ke alur kalkulasi tarif, seluruh jaminan TypeScript di bagian hilir ikut mati. Gunakan hanya sebagai jalan keluar terakhir saat memigrasi library lama, bukan untuk kode aplikasi.
2. **`unknown` (gerbang tipe aman):** Sama-sama dapat menampung nilai apa saja pada awalnya (seperti hasil parsing JSON atau argumen helper generik), **tetapi** TypeScript melarang operasi apa pun pada nilai `unknown` sebelum Anda mempersempit tipenya (**narrowing**) lewat pemeriksaan runtime seperti `typeof mentah === "number"` atau `typeof mentah === "string"`. Pola inilah yang menjadi tulang punggung validator schema (seperti Zod dan Standard Schema di NestJS 12).
3. **`never` (mustahil terjadi / tak pernah kembali):** Merupakan tipe untuk ekspresi atau fungsi yang tidak pernah mencapai akhir blok secara normal (misalnya fungsi yang selalu melempar `Error`), sekaligus dipakai sebagai penjaga **exhaustiveness check** di cabang `default` blok `switch`: jika semua nilai union `"MENIT" | "JAM"` sudah ditangani, sisa tipenya tinggal `never`. Bila suatu hari Anda menambah `"DETIK"` di union tanpa menambah `case`-nya, `tsc` langsung memberi error kompilasi!

### Operator, `===` vs `==`, optional chaining, dan jebakan `??` vs `||`

Operator JavaScript menyimpan beberapa perilaku bawaan yang jauh lebih berbahaya daripada C# maupun Java bila tidak diwaspadai:

1. **Pembagian selalu menghasilkan float:** Berbeda dengan C# dan Java di mana `5 / 2 == 2`, di JavaScript/TypeScript `5 / 2` langsung menjadi `2.5`! Karena itu, saat menghitung potongan diskon sen, gunakan `Math.trunc((tarifSen * diskonPersen) / 100)` supaya tidak menyelipkan desimal pecahan sen ke total bayar.
2. **Perbandingan ketat (`===` / `!==`) vs perbandingan longgar (`==` / `!=`):** Operator `==` memicu **type coercion** implisit—mesin JavaScript diam-diam mengubah tipe operand sebelum membandingkan. Contoh nyatanya: `"0" == 0` bernilai `true`, `"" == 0` bernilai `true`, dan `false == "0"` juga bernilai `true`! Walaupun TypeScript sudah menangkap sebagian perbandingan tipe jelas berbeda saat kompilasi, aturan mutlak di ekosistem TypeScript adalah **selalu gunakan `===` dan `!==`**, secara konsisten di seluruh kondisi.
3. **Optional chaining (`?.`):** Saat mengakses field bersarang seperti `layanan.metadata?.promoDiskonPersen`, jika `metadata` bernilai `undefined` atau `null`, seluruh ekspresi berhenti rapi dan menghasilkan `undefined` alih-alih meledak `TypeError: Cannot read properties of undefined`.
4. **Nullish coalescing (`??` / `??=`) vs jebakan operator OR (`||`):** Operator `||` di JavaScript lama mengevaluasi sisi kiri berdasarkan **truthy/falsy**—bukan null/undefined! Karena angka **`0`** dan string kosong **`""`** dianggap falsy di JavaScript, menulis `overrideDiskon || layanan.metadata?.promoDiskonPersen || 10` ketika pelanggan secara sah memilih **diskon `0%`** menyebabkan `0` dianggap salah sehingga diganti paksa oleh `10`! Sebaliknya, operator modern **`??`** (dan penugasan **`??=`**) **hanya** jatuh ke nilai fallback apabila sisi kiri tepat bernilai `null` atau `undefined`—menjadikan angka `0` aman terawat 100%.

> [!WARNING]
> **Jebakan:** memakai `||` untuk fallback angka opsional (seperti diskon `0%` atau DP `0` Rupiah) diam-diam menimpa angka `0` dengan nilai cadangan. Selalu pakai `??` atau `??=` untuk nilai default angka dan boolean.

### Template literal, `Intl` formatting, dan I/O di Node.js (`process.argv` & `readline/promises`)

- **Template literal dan `Intl`:** Pembatas backtick `` `...` `` mendukung interpolasi ekspresi `${...}` dan baris baru langsung di dalam teks, lebih rapi dibanding penggabungan `+`. Untuk menampilkan angka sen menjadi Rupiah (`Rp 120.000`) dan mengubah ISO timestamp UTC (`"2026-12-10T03:00:00Z"`) ke jam Indonesia Barat (`Asia/Jakarta`), manfaatkan API standar `Intl.NumberFormat("id-ID", ...)` dan `Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", ... })`.
- **Masukan CLI lewat `process.argv` vs `node:readline/promises`:** Argumen baris perintah masuk di array `process.argv.slice(2)` (mengabaikan jalur executable `node` dan path berkas `.ts`). Ketika program juga perlu membaca isian interaktif dari keyboard pengguna, Node menyediakan `createInterface` dari modul modern berbasis Promise `node:readline/promises`.
  Ada satu perilaku teknis kritis pada Node.js: saat `stdin` dijalankan dari terminal manusia (`stdin.isTTY`), Anda memanggil `await rl.question("Prompt: ")` secara berurutan. Namun ketika program menerima **piped multi-line input** (misalnya lewat pengujian otomatis atau `cat data.txt | node app.ts`), `stdin` sering mengirim seluruh baris sekaligus diikuti sinyal tutup EOF sebelum `await rl.question(...)` kedua sempat dipanggil, memicu peringatan `Detected unsettled top-level await`! Pola produksi yang tangguh memeriksa `stdin.isTTY`: memakai `rl.question()` bila interaktif, serta mengonsumsi seluruh baris lewat `for await (const line of rl)` saat non-TTY—serta **wajib memanggil `rl.close()` di dalam blok `finally`** agar stream `stdin` lepas sehingga proses Node.js dapat keluar bersih.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada TypeScript 7 (`tsc`) yang berjalan bersama mode native type stripping Node.js 26, konfigurasi `"types": ["node"]` pada `tsconfig.json` wajib dicantumkan agar definisi `node:readline/promises` maupun `node:process` terdeteksi oleh compiler. Seluruh fungsi helper pada modul ini bebas sintaks non-erasable sehingga dapat dijalankan langsung lewat `node .\file.ts`.

---

## Praktik

Pada praktik ini, kita memisahkan logika kalkulasi murni yang dapat diuji unit test (`src/tipe-dan-operator.ts`) dari modul lapisan CLI pemanggil I/O (`src/cli-kalkulator.ts`), mengikuti kebiasaan terbaik proyek NestJS dan TypeScript modern.

### Langkah 1 · Menyiapkan kontrak tipe, narrowing `unknown`, `??`, dan integer sen

Pastikan isi `kode/src/tipe-dan-operator.ts` sama persis dengan kode berikut:

```typescript
// File: src/tipe-dan-operator.ts
// Mendemonstrasikan const vs let, primitif JS + bigint, unknown vs any vs never,
// === vs ==, optional chaining (?.), nullish coalescing (?? vs ||), serta template literal.

export interface LayananSalon {
  readonly kode: string;
  readonly nama: string;
  readonly tarifSen: number;
  readonly metadata?: {
    readonly promoDiskonPersen?: number;
    readonly catatan?: string;
  };
}

export interface RingkasanBooking {
  readonly kode: string;
  readonly layanan: string;
  readonly tarifSen: number;
  readonly diskonPersen: number;
  readonly totalBayarSen: number;
  readonly catatan: string;
  readonly jadwalWib: string;
}

const FORMATTER_RUPIAH = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const FORMATTER_WIB = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "medium",
  timeStyle: "short",
});

// Helper never: dipakai saat mencapai cabang yang secara logika/tipe mustahil terjadi
export function assertTidakTerjangkau(nilai: never): never {
  throw new Error(`Keadaan tidak terduga: ${String(nilai)}`);
}

// Memvalidasi input 'unknown' lebih dulu daripada menerima 'any'
export function parseBilanganBulatPositif(mentah: unknown, namaField: string): number {
  let nilaiAngka: number;
  if (typeof mentah === "number") {
    nilaiAngka = mentah;
  } else if (typeof mentah === "string" && mentah.trim() !== "") {
    nilaiAngka = Number(mentah.trim());
  } else {
    throw new TypeError(`${namaField} harus berupa angka atau teks numerik.`);
  }

  if (!Number.isSafeInteger(nilaiAngka) || nilaiAngka <= 0) {
    throw new RangeError(`${namaField} harus bilangan bulat positif aman.`);
  }
  return nilaiAngka;
}

// Wajib pakai nullish coalescing (??), bukan OR (||), agar nilai 0 tidak tertimpa default!
export function tentukanDiskonPersen(layanan: LayananSalon, overrideDiskon?: number): number {
  const kandidat = overrideDiskon ?? layanan.metadata?.promoDiskonPersen ?? 0;
  if (!Number.isInteger(kandidat) || kandidat < 0 || kandidat > 100) {
    throw new RangeError("Diskon persen harus integer antara 0 sampai 100.");
  }
  return kandidat;
}

export function hitungTagihanSen(
  layanan: LayananSalon,
  overrideDiskon: number | undefined,
  waktuUtcIso: string,
): RingkasanBooking {
  const waktuUtc = new Date(waktuUtcIso);
  if (Number.isNaN(waktuUtc.getTime())) {
    throw new RangeError("Timestamp booking UTC tidak valid.");
  }

  const diskonPersen = tentukanDiskonPersen(layanan, overrideDiskon);
  // Math.trunc memastikan pembagian uang dalam sen tetap integer utuh (bukan float sisa desimal)
  const potonganSen = Math.trunc((layanan.tarifSen * diskonPersen) / 100);
  const totalBayarSen = layanan.tarifSen - potonganSen;

  // Optional chaining (?.) + ?? memberi fallback aman bila metadata atau catatan null/undefined
  let catatan: string | undefined = layanan.metadata?.catatan;
  catatan ??= "Tidak ada catatan khusus";

  return {
    kode: layanan.kode,
    layanan: layanan.nama,
    tarifSen: layanan.tarifSen,
    diskonPersen,
    totalBayarSen,
    catatan,
    jadwalWib: `${FORMATTER_WIB.format(waktuUtc)} WIB`,
  };
}

// Memakai bigint ketika menjumlahkan akumulasi omzet sen berskala besar melampaui 9 kuadriliun sen
export function jumlahkanOmzetSen(daftarSen: readonly number[]): bigint {
  let total = 0n;
  for (const sen of daftarSen) {
    total += BigInt(sen);
  }
  return total;
}

export function formatRupiahDariSen(sen: number | bigint): string {
  const nilaiRupiah = typeof sen === "bigint" ? sen / 100n : Math.trunc(sen / 100);
  return FORMATTER_RUPIAH.format(nilaiRupiah);
}
```

### Langkah 2 · Program CLI (`process.argv` + `readline/promises`) dan unit test

Lapisan pemanggil di `kode/src/cli-kalkulator.ts` menangani input melalui `process.argv` bila argumen lengkap atau lewat `node:readline/promises` secara aman untuk kedua mode TTY dan pipa `stdin`:

```typescript
// File: src/cli-kalkulator.ts
// Mendemonstrasikan pembacaan input via process.argv atau node:readline/promises,
// konversi ke integer sen, serta template literal ringkasan booking salon-melati-rekaan.

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import {
  formatRupiahDariSen,
  hitungTagihanSen,
  parseBilanganBulatPositif,
  type LayananSalon,
} from "./tipe-dan-operator.ts";

async function bacaInput(): Promise<{
  nama: string;
  tarifRupiah: string;
  diskonRaw: string | undefined;
  waktuUtc: string;
}> {
  const args = process.argv.slice(2);
  if (args.length >= 2) {
    return {
      nama: args[0],
      tarifRupiah: args[1],
      diskonRaw: args[2],
      waktuUtc: args[3] ?? "2026-12-10T03:00:00Z",
    };
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    let nama = "";
    let tarifRupiah = "";
    let diskonStr = "";
    let waktuStr = "";

    if (stdin.isTTY) {
      nama = (await rl.question("Nama layanan  : ")).trim();
      tarifRupiah = (await rl.question("Tarif (Rp)    : ")).trim();
      diskonStr = (await rl.question("Diskon (%)    : ")).trim();
      waktuStr = (await rl.question("Waktu UTC ISO : ")).trim();
    } else {
      const baris: string[] = [];
      for await (const line of rl) {
        baris.push(line.trim());
      }
      nama = baris[0] ?? "";
      tarifRupiah = baris[1] ?? "";
      diskonStr = baris[2] ?? "";
      waktuStr = baris[3] ?? "";
    }

    return {
      nama,
      tarifRupiah,
      diskonRaw: diskonStr === "" ? undefined : diskonStr,
      waktuUtc: waktuStr === "" ? "2026-12-10T03:00:00Z" : waktuStr,
    };
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const input = await bacaInput();
  const namaLayanan = input.nama.trim() || "Creambath Melati";
  const tarifRupiah = parseBilanganBulatPositif(input.tarifRupiah, "Tarif (Rp)");

  let overrideDiskon: number | undefined;
  if (input.diskonRaw !== undefined && input.diskonRaw !== "") {
    const angka = Number(input.diskonRaw);
    if (!Number.isInteger(angka)) {
      throw new TypeError("Diskon (%) harus bilangan bulat.");
    }
    overrideDiskon = angka;
  }

  const layanan: LayananSalon = {
    kode: "SLN-01",
    nama: namaLayanan,
    tarifSen: tarifRupiah * 100,
    metadata: { promoDiskonPersen: 10 },
  };

  const hasil = hitungTagihanSen(layanan, overrideDiskon, input.waktuUtc);

  console.log(`=== Ringkasan Layanan · salon-melati-rekaan ===
Kode     : ${hasil.kode}
Layanan  : ${hasil.layanan}
Jadwal   : ${hasil.jadwalWib}
Tarif    : ${formatRupiahDariSen(hasil.tarifSen)}
Diskon   : ${hasil.diskonPersen}%
Catatan  : ${hasil.catatan}
Total    : ${formatRupiahDariSen(hasil.totalBayarSen)}`);
}

try {
  await main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
```

Lengkapi juga suite test otomatis di `kode/test/tipe-dan-operator.test.ts` memakai `node:test`:

```typescript
// File: test/tipe-dan-operator.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatRupiahDariSen,
  hitungTagihanSen,
  jumlahkanOmzetSen,
  parseBilanganBulatPositif,
  tentukanDiskonPersen,
  type LayananSalon,
} from "../src/tipe-dan-operator.ts";

describe("Modul 02 · Tipe data & operator TypeScript", () => {
  const layananPromo: LayananSalon = {
    kode: "SLN-CREAM",
    nama: "Creambath Aromaterapi",
    tarifSen: 15_000_000, // Rp 150.000
    metadata: { promoDiskonPersen: 15 },
  };

  it("mempertahankan diskon 0% dengan operator ?? alih-alih ||", () => {
    const diskon = tentukanDiskonPersen(layananPromo, 0);
    assert.equal(diskon, 0);

    const hasil = hitungTagihanSen(layananPromo, 0, "2026-12-10T03:00:00Z");
    assert.equal(hasil.totalBayarSen, 15_000_000);
    assert.equal(hasil.catatan, "Tidak ada catatan khusus");
    assert.match(hasil.jadwalWib, /10[.,]00 WIB/);
  });

  it("mem-parse unknown valid dan menolak nilai negatif atau teks", () => {
    assert.equal(parseBilanganBulatPositif(" 250000 ", "Tarif"), 250000);
    assert.throws(() => parseBilanganBulatPositif(-10, "Tarif"), RangeError);
    assert.throws(() => parseBilanganBulatPositif(null, "Tarif"), TypeError);
  });

  it("menghitung akumulasi omzet sen memakai bigint tanpa batas float", () => {
    const total = jumlahkanOmzetSen([15_000_000, 20_000_000]);
    assert.equal(total, 35_000_000n);
    assert.match(formatRupiahDariSen(total), /350\.000/);
  });
});
```

Pasang dependency lokal, lakukan type checking, jalankan program langsung, lalu verifikasi test suite:

```powershell
pnpm install
pnpm run typecheck
node .\src\cli-kalkulator.ts "Potong & Blow" 120000 0
pnpm test
```

Output dari `cli-kalkulator.ts` memperlihatkan bahwa nilai diskon `0%` dipertahankan persis tanpa tertimpa `promoDiskonPersen: 10`:

```text
=== Ringkasan Layanan · salon-melati-rekaan ===
Kode     : SLN-01
Layanan  : Potong & Blow
Jadwal   : 10 Des 2026, 10.00 WIB
Tarif    : Rp 120.000
Diskon   : 0%
Catatan  : Tidak ada catatan khusus
Total    : Rp 120.000
```

Anda juga dapat menguji mode pembacaan interaktif (`node:readline/promises`) tanpa argumen dengan menyalurkan data lewat `stdin`, serta membangun bundel JavaScript ke folder `dist/` memakai `tsconfig.build.json`:

```powershell
@"
Hair Spa
200000
0

"@ | node .\src\cli-kalkulator.ts

pnpm run build
node .\dist\cli-kalkulator.js "Potong & Blow" 120000 0
```

Perhatikan bagaimana fungsi pembantu di `cli-kalkulator.ts` mendeteksi apakah stream berasal dari terminal interaktif (`stdin.isTTY`) atau pipa teks (`for await (const line of rl)`), lalu menutup `rl.close()` di blok `finally` sehingga proses keluar bersih dengan exit code `0`. Untuk menjalankan seluruh verifikasi otomatis sekaligus (type checking, build `dist/`, native type stripping args dan pipa `stdin`, unit test, serta semua 4 solusi latihan), jalankan dari folder `kode/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Terapkan lima konvensi inti berikut pada setiap layanan TypeScript dan proyek NestJS:

- **Default ke `const`, turunkan ke `let` hanya bila mutasi memang diperlukan, dan larang `var` lewat konfigurasi linter:** Deklarasi `const` memudahkan pembaca memastikan bahwa binding variabel tidak pernah dialihkan di tengah logika bisnis yang panjang.
- **Jangan pernah menyimpan nilai uang dalam satuan pecahan Rupiah desimal (`number` float):** Selalu simpan dalam bilangan bulat minor unit (sen) dengan verifikasi `Number.isSafeInteger(...)`, atau `bigint` bila menampung total transaksi skala besar. Gunakan `Math.trunc` setiap kali menghitung pembagian persentase diskon atau pajak.
- **Gunakan `unknown` di batas penerimaan data eksternal, bukan `any`:** Nilai dari `process.argv`, body request JSON, maupun `localStorage`/`stdin` selalu diperlakukan sebagai `unknown`, baru dipersempit ke interface terdefinisi setelah melewati validasi tipe runtime.
- **Wajib `===` dan `??` (bukan `==` maupun `||`):** Jangan biarkan type coercion implisit atau falsy evaluation merusak logika angka `0` maupun string kosong yang sah.
- **Tulis `try ... finally { rl.close(); }` pada pemakaian `node:readline/promises`:** Jangan sampai stream `stdin` dibiarkan terbuka ketika terjadi error parsing sehingga proses worker atau skrip CLI menggantung tanpa berhenti.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `||` alih-alih `??` untuk nilai default numerik atau opsional

Developer menuliskan fallback singkat untuk mengambil tarif diskon atau jumlah DP menggunakan operator logika OR (`||`):

```typescript
// Pseudo-code (salah — angka 0 dianggap falsy oleh ||!)
const overrideDiskon = 0; // pelanggan memilih bebas diskon 0%
const diskonTerpakai = overrideDiskon || 10; // Hasilnya 10, bukan 0!
```

Karena `0` adalah nilai falsy di JavaScript, operator `||` langsung mengabaikan niat eksplisit `0` dan mengenakan fallback `10%`. Perbaikannya selalu menggunakan operator nullish coalescing: `const diskonTerpakai = overrideDiskon ?? 10;`.

### 2. Mengandalkan `: any` atau `as Tipe` tanpa pemeriksaan runtime

Agar compiler cepat diam saat membaca input mentah `string | unknown`, developer menyelipkan penegasan `as number`:

```typescript
// Pseudo-code (salah — anotasi tipe TypeScript dihapus di runtime!)
const inputTarif = "150000" as unknown as number;
const denganAdmin = inputTarif + 5000; // Menghasilkan string "1500005000"!
```

Saat TypeScript menghapus seluruh anotasi tipe menjadi JavaScript murni (**type erasure**), `"150000"` tetap berupa `string`. Operator `+` berubah menjadi penggabungan string alih-alih penjumlahan aritmetika! Perbaikannya adalah menerima `unknown` dan memvalidasinya secara eksplisit dengan `Number.isSafeInteger(...)`.

### 3. Mengabaikan penutupan `readline/promises` dan perilaku non-TTY pada `stdin`

Memanggil `rl.question(...)` berkali-kali secara berurutan tanpa memeriksa `stdin.isTTY` dan tanpa blok `finally`:

```typescript
// Pseudo-code (salah — race kondisi EOF saat stdin dipipa & berpotensi gantung)
const rl = createInterface({ input: stdin, output: stdout });
const a = await rl.question("Nama: ");
const b = await rl.question("Tarif: "); // Gagal saat EOF piped tiba lebih dulu!
```

Ketika masukan diberikan secara multi-baris lewat pipe (`stdin` menutup segera sesudah flush data baris pertama), panggilan `rl.question()` kedua berisiko menggantung sebagai unsettled top-level await. Pisahkan jalur `stdin.isTTY` (`rl.question`) dari mode piped (`for await (const line of rl)`) di dalam `try ... finally { rl.close(); }`.

---

## Di dunia nyata

Ketika Anda beralih ke framework **NestJS** di Bagian II hingga membangun API booking **salon-melati-rekaan** dan **studio-senja-rekaan**, seluruh fondasi variabel dan operator modul ini menjadi pilar keandalan produksi:

- **Pemetaan database & Prisma ORM:** Kolom mata uang di skema PostgreSQL berjenis `BIGINT` (`tarif_sen`) terpetakan rapi ke integer atau `bigint` di TypeScript tanpa risiko selisih pembulatan floating-point ketika API melakukan perhitungan DP atau laporan komisi terapis.
- **Pipe validasi dan Standard Schema:** Payload HTTP request masuk sebagai objek JSON bertipe mentah (`unknown`), lalu divalidasi oleh DTO/schema validasi (seperti Zod melalui Standard Schema) sebelum masuk ke controller dan service sehingga `any` tersingkir dari seluruh lapisan bisnis.
- **Konfigurasi tenant dan flag opsional:** Operator `?.` dan `??` bekerja di seluruh konfigurasi tenant booking (misalnya membaca tarif lembur atau aturan grace period `0` menit dari metadata cabang tanpa merusak tipe data maupun memicu error `undefined`).

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji dengan `tsc --noEmit` dan `node --test`, serta bandingkan hasilnya dengan folder `solusi/`.

1. **[Dasar]** Buat berkas mandiri `kartu-layanan.ts` beserta test `kartu-layanan.test.ts` yang mendeklarasikan interface `KartuLayanan` (properti `kode`, `nama`, `durasiMenit`, `tarifSen`, `aktif`), menjaga seluruh harga dalam integer sen, memakai `const` dan `import.meta.main`, serta memformat kartu output dengan template literal.
   - *Kriteria selesai:* `node .\kartu-layanan.ts` mencetak `[AKTIF] SLN-01 - Creambath Aromaterapi (60 menit) · Rp 150.000`, dan `tsc --noEmit` serta `node --test` lulus.
2. **[Menengah]** Buat modul `parser-durasi.ts` untuk memvalidasi input bertipe `unknown` ke satuan durasi (`"MENIT" | "JAM"`). Gunakan helper bertipe pengembalian `never` di cabang `default` `switch`, lakukan narrowing `typeof` dan `Number.isSafeInteger`, serta lempar `TypeError`/`RangeError` untuk nilai tidak valid.
   - *Kriteria selesai:* masukan `("90", "MENIT")` mengembalikan `90`, `(2, "JAM")` mengembalikan `120`, sedangkan `undefined`, `"0"`, dan `1.5` melempar `TypeError`/`RangeError`.
3. **[Menengah]** Buat modul `opsi-booking.ts` yang menerapkan default konfigurasi tenant memakai operator `?.`, `??`, dan `??=` atas `dpPersen`, `biayaLayananSen`, dan `labelCabang`. Buktikan lewat unit test bahwa `dpPersen: 0` tidak tertimpa default `30`.
   - *Kriteria selesai:* test memverifikasi `dpPersen: 0` dan `biayaLayananSen: 0` tetap `0`, sementara field `null`/`undefined` terisi fallback `"Studio Utama"`, `30`, dan `500_000`.
4. **[Tantangan]** Buat kalkulator kasir CLI `kasir-booking.ts` untuk **studio-senja-rekaan** yang mendukung input lewat `process.argv` maupun `node:readline/promises` (`isTTY` vs `for await`), menghitung potongan diskon persen dan PPN `11%` sepenuhnya dalam integer sen (`Math.trunc`), memformat jam slot UTC ke WIB, dan mengembalikan `process.exitCode = 1` jika input gagal validasi.
   - *Kriteria selesai:* memanggil CLI `"Nadia Putri" "Foto Katalog" 500000 0 "2026-12-10T05:00:00Z"` mencetak total `Rp 555.000`, mode `stdin` pipa lulus tanpa hang, dan input non-angka mengembalikan exit code `1`.

---

## Ringkasan

- Gunakan `const` secara default, `let` hanya ketika re-assignment dibutuhkan, dan hindari `var` karena hoisting serta function scope.
- JavaScript memiliki tujuh tipe primitif tanpa tipe uang desimal eksak; backend Node.js/TypeScript menyimpan harga dalam integer minor unit sen (`Number.isSafeInteger` + `Math.trunc`) atau `bigint`.
- Hindari `any`; selalu terima data eksternal mentah sebagai `unknown`, persempit dengan narrowing eksplisit, dan manfaatkan `never` sebagai penjaga kondisi mustahil.
- Wajib gunakan `===` (bukan `==` ber-type coercion) dan `??` / `??=` (bukan `||` agar nilai `0` tidak tertimpa fallback).
- Tangani input CLI interaktif dengan `node:readline/promises` yang ditutup di blok `finally` dan bedakan jalur TTY vs `for await` saat menerima pipa `stdin`.

---

## Referensi resmi

- [TypeScript Handbook — Everyday Types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
- [TypeScript Handbook — Narrowing (`unknown`, `typeof`, `never`)](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [MDN Web Docs — Expressions and operators (`??`, `?.`, `===`)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators)
- [Node.js v26 Documentation — Readline (`node:readline/promises`)](https://nodejs.org/docs/latest/api/readline.html)
- [Node.js v26 Documentation — TypeScript Erasable Syntax](https://nodejs.org/docs/latest/api/typescript.html)

---

← [01 · Persiapan & program pertama](../01-persiapan-dan-program-pertama/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [03 · Control flow](../03-control-flow/README.md) →
