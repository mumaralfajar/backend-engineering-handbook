<!-- status:draft -->

# Modul 11 · Functional programming & immutability

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memperlakukan fungsi sebagai first-class citizen di JavaScript/TypeScript serta merancang [higher-order function](../../../05-lampiran/glosarium.md#higher-order-function) yang menerima maupun mengembalikan fungsi berparameter tipe ketat.
2. Membangun pipeline pengolahan koleksi deklaratif menggunakan `filter`, `map`, dan `reduce` atas angka minor unit (`sen`) tanpa memutasi array sumber sedikit pun.
3. Menjaga prinsip [immutability](../../../05-lampiran/glosarium.md#immutability) menggunakan properti `readonly`, `ReadonlyArray<T>`, operator spread non-destruktif (`{ ...item, tag: [...item.tag] }`), serta memahami batas dangkal `Object.freeze`.
4. Membedakan [pure function](../../../05-lampiran/glosarium.md#pure-function) yang deterministik dari fungsi ber-efek samping agar logika bisnis **salon-melati-rekaan & studio-senja-rekaan** mudah diuji dalam milidetik tanpa mock server.
5. Menerapkan pengantar [currying](../../../05-lampiran/glosarium.md#currying) (`(persen) => (hargaSen) => ...`) dan komposisi fungsi (`pipe2` / `compose2`) untuk menyusun kalkulasi tarif berlapis secara modular.

---

## Konsep

Saat mengelola logika pemesanan layanan **salon-melati-rekaan** dan **studio-senja-rekaan**, kode paling rentan bug biasanya bukan pada query SQL melainkan pada manipulasi objek dan array secara in-place (`item.hargaSen -= diskon;`, `paket.tag.push('VIP');`). Begitu sebuah array layanan dibagikan ke komponen cache di memori atau melewati beberapa tahap kalkulasi promo, satu baris `.push()` atau `.sort()` (ingat: `Array.prototype.sort()` mutates in-place di JS tradisional!) langsung mengubah data asli untuk request lain.

Pendekatan **functional programming** dengan **immutability** di TypeScript memecahkan persoalan tersebut dari akar: setiap fungsi bertindak seperti pipa matematika murni—menerima input bertipe `readonly`, memproses nilai secara deklaratif (`filter`, `map`, `reduce`), dan selalu menghasilkan nilai baru tanpa menyentuh struktur sumber sedikit pun.

```
Transformasi fungsional & immutable (salon-melati-rekaan & studio-senja-rekaan)
   │
   ├──► Data sumber immutable ('readonly' compile-time + Object.freeze runtime)
   │       └─► Tambah tag non-destruktif: { ...item, tag: [...item.tag, tagBaru] }
   │
   ├──► First-class & Higher-Order Function
   │       └─► Factory predikat: buatFilterHargaMin(batasSen) -> (item) => boolean
   │
   └──► Komposisi Pipeline Deklaratif
           ├─► Array HOF murni: .filter(...).map(...).reduce(...)
           └─► Currying & Pipe: pipe2(terapkanDiskonCurry(10), tambahBiayaAdmin)
```

### 1. Function sebagai First-Class Citizen dan Higher-Order Function

Di TypeScript dan ECMAScript modern, fungsi adalah nilai warga kelas satu (**first-class citizen**) yang persis setara dengan string atau objek: Anda boleh menyimpannya ke `const`, meletakkannya di dalam objek lookup atau array middleware, mengirimkannya sebagai argumen parameter fungsi lain, maupun mengembalikannya sebagai nilai balik pabrik fungsi.

Fungsi yang menerima fungsi lain sebagai argumen atau mengembalikan fungsi baru sebagai hasil disebut **[higher-order function](../../../05-lampiran/glosarium.md#higher-order-function) (HOF)**:

- **`buatFilterHargaMin(batasSen)`**: Alih-alih menulis berulang `item => item.hargaSen >= 100_000` di lima file layanan berbeda, factory ini menangkap nilai `batasSen` di dalam [closure](../../../05-lampiran/glosarium.md#closure) dan mengembalikan predikat siap pakai bertipe `(item: LayananBooking) => boolean`.
- **Closure tanpa mutasi tersembunyi**: Closure sangat berguna menyimpan konfigurasi tetap seperti `batasSen` atau `persen`, tetapi berbahaya bila menangkap variabel counter `let` yang ikut diubah-ubah lintas pemanggilan asinkron. Pastikan variabel yang diikat closure fungsi murni bersifat `const`.

### 2. Pipeline Deklaratif: `map`, `filter`, dan `reduce`

Dibandingkan loop `for (let i = 0; i < arr.length; i++)` imperatif yang rentan salah indeks dan tercampur variabel akumulator mutable di luar loop, tiga metode array utama ini memisahkan tanggung jawab menjadi langkah mikro yang jelas:

| Method Array | Transformasi Bentuk Data | Contoh Penggunaan Bisnis | Mutasi Array Sumber? |
| :--- | :--- | :--- | :--- |
| **`.filter(predikat)`** | Memilih sebagian elemen (`length <= asal`) | Menyaring layanan bertarif >= `100_000` sen | Tidak (kembalikan array baru) |
| **`.map(proyeksi)`** | Mengubah setiap elemen 1-ke-1 (`length == asal`) | Mengambil kolom `hargaSen` saja dari array objek | Tidak (kembalikan array baru) |
| **`.reduce(reducer, awal)`** | Melipat seluruh array menjadi satu nilai akumulasi | Menjumlahkan total `hargaSen` (`acc + harga`, awal `0`) | Tidak (mengembalikan nilai baru) |

Penting diingat: **seluruh argumen pada `.reduce(fn, nilaiAwal)` sebaiknya selalu diberi `nilaiAwal` eksplisit** (seperti `0` atau objek/map baru). Memanggil `.reduce(fn)` tanpa nilai awal pada array kosong langsung melempar `TypeError: Reduce of empty array with no initial value` di runtime V8! Selain itu, pahami pula method immutable modern standar ES2023+ yang wajib diketahui pada array Node.js 26: **`.toSorted()`**, **`.toReversed()`**, dan **`.with(index, value)`**—ketiganya memulangkan salinan baru alih-alih memodifikasi array asal seperti `.sort()` atau `.reverse()` lawas.

Untuk skenario pengolahan koleksi yang lebih kaya di backend NestJS tanpa mengimpor library Lodash atau Ramda, tiga fungsi bawaan JavaScript/Node.js 26 berikut menggantikan hampir seluruh loop imperatif:

1. **`.flatMap(item => item.daftarSlot)`**: Menggabungkan `.map()` lalu meratakan satu tingkat array bersarang sekaligus, sangat ideal saat menggabungkan jadwal slot dari beberapa cabang **salon-melati-rekaan** ke satu daftar datar.
2. **`.some(predikat)` dan `.every(predikat)`**: Melakukan short-circuit seketika saat satu kecocokan ditemukan (`.some`) atau saat satu pelanggaran syarat ditemukan (`.every`), jauh lebih efisien daripada `.filter(...).length > 0` yang masih memindai seluruh sisa array.
3. **`Object.groupBy(daftar, item => item.tenant)` (ES2024+, native di Node.js 26)**: Mengelompokkan array objek ke kamus berdasarkan key kategori dengan satu pemanggilan deklaratif yang sebelumnya membutuhkan blok `.reduce()` panjang penuh boilerplate pengecekan array per key!

| Operasi Koleksi | Cara Imperatif Rawan Mutasi | Cara Deklaratif Immutable Node.js 26 / TS 7 |
| :--- | :--- | :--- |
| Urutkan berdasarkan harga | `daftar.sort((a, b) => a.hargaSen - b.hargaSen)` | `daftar.toSorted((a, b) => a.hargaSen - b.hargaSen)` |
| Ubah 1 elemen pada indeks | `daftar[idx] = itemBaru` | `daftar.with(idx, itemBaru)` |
| Balik urutan terbalik | `daftar.reverse()` | `daftar.toReversed()` |
| Gabung beberapa sub-array | Loop ganda + `hasil.push(...)` | `cabang.flatMap(c => c.paket)` |
| Kelompokkan per tenant | `reduce` + mutasi objek sementara | `Object.groupBy(paket, p => p.tenant)` |

Bagaimana menjaga immutability saat bekerja dengan `Set` dan `Map` di TypeScript? Prinsipnya identik dengan array spread:
- Menambah entri ke `ReadonlySet<string>` tanpa mutasi: `const tagBaru = new Set([...tagLama, 'PRIORITAS']);`.
- Memperbarui kunci di `ReadonlyMap<string, number>` secara non-destruktif: buat salinan baru via `const petaBaru = new Map(petaLama).set(kode, nominal);`.
- Untuk tabel konfigurasi statis yang tidak berubah sejak aplikasi menyala, gabungkan literal objek atau tuple dengan akhiran **`as const`** (seperti `const TENANT_AKTIF = ['salon-melati-rekaan', 'studio-senja-rekaan'] as const;`) sehingga seluruh elemen otomatis berstatus `readonly` mendalam sekaligus bertipe union literal ketat pada compile time.

### 3. Immutability: `readonly`, Spread Operator, dan Jebakan `Object.freeze`

Di TypeScript, kita memiliki dua lapisan perlindungan data: **compile-time** oleh `tsc` (`tsgo`) dan **runtime** oleh mesin JavaScript V8:

1. **Compile-time (`readonly` & `readonly string[]`)**: Menandai properti interface memakai `readonly` dan parameter array memakai `readonly LayananBooking[]` (atau `ReadonlyArray<T>`) membuat TypeScript 7 langsung menolak percobaan `.push()`, `.pop()`, atau `item.hargaSen = 0` pada kompilasi. Namun setelah [type stripping](../../../05-lampiran/glosarium.md#type-stripping) membuang tipe untuk dieksekusi di Node.js 26, modifier `readonly` tidak berbekas di runtime—jika ada kode JavaScript eksternal yang memanggil `(arr as string[]).push(...)`, array tersebut masih bisa berubah!
2. **Pembaruan non-destruktif via Spread (`{ ...item, tag: [...item.tag, tagBaru] }`)**: Operator spread membuat salinan dangkal (shallow copy) pada objek dan menyalin elemen array ke array baru sehingga objek awal tetap utuh. Perlu diperhatikan bahwa bila objek punya properti bersarang (seperti array `tag`), Anda juga wajib ikut melakukan spread pada array `tag` tersebut (`[...item.tag, tagBaru]`); jika tidak, objek salinan tetap berbagi referensi array `tag` yang sama dengan objek lama!
3. **Runtime immutability dengan `Object.freeze`**: Memanggil `Object.freeze(objek)` mencegah penambahan, penghapusan, atau pengubahan properti di V8 (dalam ESM mode strict, percobaan modifikasi langsung melempar `TypeError`!). Namun **`Object.freeze` juga bersifat dangkal (shallow)**: ia hanya membekukan properti level pertama! Jika properti `kodeFitur` berisi array biasa tanpa dibekukan ulang memakai `Object.freeze([...kodeFitur])`, kode luar masih bisa memanggil `konfig.kodeFitur.push('Y')`! Fungsi helper `bekukanKonfigDalam` memperlihatkan cara membekukan struktur konfigurasi dan array di dalamnya sekaligus.

### 4. Pure Functions vs Side Effects

Suatu **[pure function](../../../05-lampiran/glosarium.md#pure-function)** memenuhi dua prinsip dasar:
1. Deterministik: masukan yang sama selalu mengembalikan hasil persis sama (misalnya `terapkanDiskonCurry(10)(200_000)` selalu mengembalikan `180_000`).
2. Bebas efek samping (**side effects**): tidak mengubah objek argumen masuk, tidak menulis ke variabel global, tidak membaca `Date.now()` atau `Math.random()`, serta tidak menulis ke konsol/file/database.

Memisahkan logika perhitungan tarif ke pure function di modul domain (`fungsional-immutability.ts`) membuat seluruh test unit `node --test` berjalan cepat tanpa menyiapkan mock HTTP atau koneksi database, sekaligus mempermudah pelacakan bug di layanan NestJS.

### 5. Pengantar Currying dan Composition (`pipe2` / `compose2`)

**[Currying](../../../05-lampiran/glosarium.md#currying)** mengubah fungsi berparameter majemuk `f(persen, hargaSen)` menjadi rangkaian fungsi unary (satu parameter) bersarang: `const terapkanDiskonCurry = (persen: number) => (hargaSen: number) => ...`.

Mengapa currying sangat serasi dipakai bersama `.map()` dan komposisi fungsi?
1. Anda bisa menyiapkan fungsi spesialis via partial application: `const diskonMember10 = terapkanDiskonCurry(10);`.
2. Karena `diskonMember10` menerima tepat satu argumen bertipe `number` dan mengembalikan `number`, ia langsung pas disambungkan ke fungsi komposisi dua langkah seperti `pipe2(diskonMember10, tambahBiayaAdmin)` atau langsung diteruskan ke `daftarHarga.map(diskonMember10)` tanpa lambda tambahan! Perbedaan urutan: **`pipe2(f, g)`** menjalankan `f` lebih dulu lalu hasilnya diteruskan ke `g` (mengikuti urutan baca kiri-ke-kanan alami), sedangkan **`compose2(g, f)`** mengikuti notasi matematika `g(f(x))` di mana argumen kanan dieksekusi pertama.

Dalam proyek nyata **salon-melati-rekaan**, pola HOF + currying juga sangat efektif untuk menyusun decorator fungsi atau middleware pembungkus yang mengukur durasi maupun memvalidasi batas tenant secara deklaratif. Alih-alih menulis berulang blok `try/catch` atau pemeriksaan `tenantId` di tiap fungsi kalkulasi, Anda membungkus pure function dengan HOF yang hanya menerima dan mengembalikan tipe kompatibel tanpa mengubah struktur asli fungsi intinya—sehingga setiap fungsi tetap ringkas, mudah diuji terpisah, dan aman dirangkai ulang saat aturan bisnis salon berubah.

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan method mutasi array in-place seperti `.sort()`, `.reverse()`, atau `.splice()` langsung pada array `props`, array hasil cache di memori, maupun parameter fungsi yang bertipe `Array`. Selalu salin dulu (`[...arr].sort(...)`) atau gunakan method ES2023+ yang non-destruktif (`.toSorted()`, `.toReversed()`, `.toSpliced()`) yang sudah didukung penuh di Node.js 26 dan TypeScript `lib: ["esnext"]`.

> [!WARNING]
> **Jebakan:** `Object.freeze(konfig)` tidak membekukan array atau objek di properti bersarangnya (shallow freeze). Jika konfigurasi tenant multi-tier disimpan sebagai singleton di memori aplikasi NestJS lalu ada modul lain yang tidak sengaja memanggil `.push()` pada array fitur di dalamnya, `TypeError` tidak muncul dan state konfigurasi global tercemar lintas tenant! Selalu terapkan pembekuan bertahap seperti `Object.freeze([...kodeFitur])` atau tipe `readonly` di TypeScript sekaligus di runtime boundary.

> [!NOTE]
> **Yang baru di versi berikutnya:** ECMAScript modern (sudah didukung langsung oleh runtime V8 pada Node.js 26 dan tersedia di tipe `"lib": ["esnext"]` TypeScript 7) menambahkan method **Iterator Helpers** (`.map()`, `.filter()`, `.take()`, `.toArray()`) pada iterator langsung serta method array non-destruktif (`toSorted`, `toReversed`, `with`) tanpa harus memasang library eksternal tambahan hanya untuk memproses data array atau generator secara fungsional dan immutable.

---

## Praktik

Pada latihan utama ini kita membangun modul helper fungsional **salon-melati-rekaan & studio-senja-rekaan** di `03-nestjs/bagian-1-bahasa-typescript/11-functional-programming-dan-immutability/kode/` dengan konfigurasi ketat TypeScript 7 (`strict: true`, `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`) serta Node.js 26.

Konfigurasi `package.json`:

```json
{
  "name": "belajar-modul-11-functional-immutability",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-fungsional.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "esnext",
    "lib": ["esnext"],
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
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

### Modul fungsional & immutability: `src/fungsional-immutability.ts`

```ts
// File: src/fungsional-immutability.ts
export interface LayananBooking {
  readonly id: string;
  readonly tenant: string;
  readonly hargaSen: number;
  readonly durasiMenit: number;
  readonly tag: readonly string[];
}

// 1. First-class function & Higher-Order Function (mengembalikan fungsi predikat)
export function buatFilterHargaMin(batasSen: number): (item: LayananBooking) => boolean {
  return (item) => item.hargaSen >= batasSen;
}

// 2. Pure function + pipeline deklaratif map / filter / reduce
export function hitungTotalFilterSen(
  daftar: readonly LayananBooking[],
  predikat: (item: LayananBooking) => boolean,
): number {
  return daftar
    .filter(predikat)
    .map((item) => item.hargaSen)
    .reduce((akumulasi, harga) => akumulasi + harga, 0);
}

// 3. Immutability: spread non-destruktif pada object & readonly array
export function tambahTagNonDestruktif(
  item: LayananBooking,
  tagBaru: string,
): LayananBooking {
  if (item.tag.includes(tagBaru)) {
    return item;
  }
  return {
    ...item,
    tag: [...item.tag, tagBaru],
  };
}

// Object.freeze bersifat dangkal (shallow): pastikan nested array ikut dibekukan bila dibagikan
export function bekukanKonfigDalam(namaTenant: string, kodeFitur: readonly string[]) {
  return Object.freeze({
    namaTenant,
    kodeFitur: Object.freeze([...kodeFitur]),
  });
}

// 4. Currying & Function Composition
export const terapkanDiskonCurry =
  (persen: number) =>
  (hargaSen: number): number => {
    const faktor = 1 - persen / 100;
    return Math.round(hargaSen * faktor);
  };

export function pipe2<A, B, C>(pertama: (a: A) => B, kedua: (b: B) => C): (a: A) => C {
  return (masukan: A) => kedua(pertama(masukan));
}
```

### Program utama demonstrasi CLI: `src/cli-fungsional.ts`

```ts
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
```

### Pengujian unit otomatis: `test/fungsional-immutability.test.ts`

```ts
// File: test/fungsional-immutability.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bekukanKonfigDalam,
  buatFilterHargaMin,
  hitungTotalFilterSen,
  pipe2,
  tambahTagNonDestruktif,
  terapkanDiskonCurry,
  type LayananBooking,
} from '../src/fungsional-immutability.ts';

describe('fungsional-immutability Modul 11', () => {
  it('HOF dan pure map/filter/reduce menghitung total tanpa mutasi input', () => {
    const daftar: readonly LayananBooking[] = [
      { id: '1', tenant: 'salon-melati-rekaan', hargaSen: 120_000, durasiMenit: 45, tag: ['spa'] },
      { id: '2', tenant: 'studio-senja-rekaan', hargaSen: 70_000, durasiMenit: 30, tag: ['cetak'] },
    ];
    const total = hitungTotalFilterSen(daftar, buatFilterHargaMin(100_000));
    assert.equal(total, 120_000);
    assert.equal(daftar.length, 2);
  });

  it('spread non-destruktif dan Object.freeze melindungi state', () => {
    const item: LayananBooking = { id: '1', tenant: 'salon-melati-rekaan', hargaSen: 100_000, durasiMenit: 30, tag: ['a'] };
    const baru = tambahTagNonDestruktif(item, 'b');
    assert.deepEqual(item.tag, ['a']);
    assert.deepEqual(baru.tag, ['a', 'b']);

    const beku = bekukanKonfigDalam('melati', ['X']);
    assert.throws(() => {
      (beku.kodeFitur as string[]).push('Y');
    }, TypeError);
  });

  it('currying dan pipe2 menyusun transformasi fungsional murni', () => {
    const hitung = pipe2(terapkanDiskonCurry(20), (x: number) => x + 10_000);
    assert.equal(hitung(100_000), 90_000);
  });
});
```

Jalankan verifikasi dari folder `kode/` atau jalankan keseluruhan skrip otomatis `pwsh -NoProfile -File .\kode\uji.ps1`. Output `node ./src/cli-fungsional.ts`:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Functional & Immutability TS ===
MapFilterReduce: totalHarga>=100k=500000 sen
ImmutableSpread: asal=1 tag | baru=2 tag | frozen=true
CurryPipe: 200000 -> 185000 sen
```

Perhatikan baris kedua dan ketiga output di atas: pemanggilan `tambahTagNonDestruktif(sebelum, 'favorit')` mengembalikan objek baru berisi `2 tag` sementara `sebelum.tag` tetap `1 tag`, `bekukanKonfigDalam` membekukan baik objek utama maupun array `kodeFitur` (`frozen=true`, sehingga percobaan `.push()` pada unit test melempar `TypeError`), dan `pipe2(diskonMember10, tambahBiayaAdmin)(200_000)` mengeksekusi diskon 10% (`180_000`) terlebih dahulu lalu menambah biaya admin `5_000` menjadi `185000 sen`.

---

## Konvensi & best practice production

1. **Tandakan parameter array serta properti objek domain memakai `readonly` / `readonly T[]`** agar fungsi layanan Anda mengomunikasikan kontrak bebas mutasi di level compiler maupun autocomplete editor.
2. **Gunakan kombinasi `.filter().map().reduce()` murni atau method non-destruktif `.toSorted()`/`.toReversed()`**, hindari mutasi array in-place (`.push()`, `.sort()`) pada data masukan fungsi publik.
3. **Pastikan nilai awal selalu disertakan pada setiap `.reduce(..., nilaiAwal)`** serta jaga fungsi pengurang murni tanpa memodifikasi objek akumulator asli di tiap iterasi apabila performa bukan isu panas (spread objek kecil) atau buat objek baru tepat pada hasil akhir.
4. **Pisahkan kalkulasi bisnis murni (tarif, diskon, pajak, penjadwalan) ke modul helper pure function terpisah dari service I/O NestJS (`PrismaService` / HTTP client).** Ini membuat 80% logika paling kritis bisa diuji seketika tanpa setup database Docker.
5. **Gunakan `Object.freeze` bertingkat atau salinan defensif (`[...arr]`) bila mengekspos objek konfigurasi global** ke modul-modul aplikasi yang berjalan dalam satu proses Node.js yang sama.
6. **Berikan nama fungsi predikat atau proyeksi yang jelas pada pipeline panjang, dan hindari menumpuk lebih dari 2–3 fungsi anonim kompleks berturut-turut** supaya stack trace dan coverage pengujian unit tetap mudah ditelusuri.
7. **Utamakan kinerja praktis pada jalur komputasi super-padat (ratusan ribu item per iterasi)**: melakukan object spread `{ ...acc }` di dalam `.reduce()` pada 100.000 elemen menciptakan 100.000 objek sampah sementara untuk GC V8. Pada fungsi internal terisolasi (encapsulated pure helper), membuat `Map` atau array lokal mutable yang diisi lewat satu loop lalu dikembalikan sebagai nilai immutable (`Object.freeze` / `ReadonlyMap`) tetap dihitung sebagai pure function selama tidak pernah membocorkan referensi ke luar fungsi.

---

## Kesalahan umum (anti-pattern)

### 1. Memanggil `.sort()` langsung pada array parameter atau cache

```ts
// Pseudo-code (salah — .sort() memutasi daftarMasuk secara in-place dan merusak urutan asal!)
function ambilTermurah(daftarMasuk: LayananBooking[]): LayananBooking | undefined {
  return daftarMasuk.sort((a, b) => a.hargaSen - b.hargaSen)[0];
}
```

Jika pemanggil lupa bahwa `.sort()` mengubah urutan array asli, pemanggil selanjutnya mendapat urutan yang berantakan. Selalu gunakan `daftarMasuk.toSorted((a, b) => a.hargaSen - b.hargaSen)[0]` (atau ubah parameter menjadi `readonly LayananBooking[]` agar TypeScript langsung mencegah pemanggilan `.sort()`).

### 2. Mengandalkan shallow spread `{ ...item }` tanpa menyalin nested object/array

```ts
// Pseudo-code (salah — salinan.tag tetap menunjuk array memori yang sama dengan asal.tag!)
const salinan = { ...asal };
salinan.tag.push('MUTASI'); // ikut memodifikasi asal.tag!
```

Spread tingkat atas hanya menyalin referensi properti. Ketika ingin memperbarui array atau objek bersarang secara immutable, ikut spread properti dalamnya (`tag: [...asal.tag, 'BARU']`).

### 3. Menganggap `Object.freeze(obj)` membekukan seluruh isi hingga terdalam

Sama seperti spread, `Object.freeze(konfig)` tidak mencegah kode lain memodifikasi array atau objek bersarang di dalamnya kecuali pembekuan dijalankan secara rekursif atau di tiap lapisan koleksi yang dibuat.

### 4. Mencampur efek samping I/O di dalam callback `.map()`

Menulis `daftar.map(async (item) => { await simpanDb(item); })` bukan hanya memicu efek samping tak terkontrol di dalam fungsi pemetaan, tetapi juga mengabaikan kendali konkurensi serta membuat urutan penyelesaian promise sulit dilacak. Gunakan loop eksplisit atau kendalikan batch promise (`Promise.allSettled`) di lapisan orkestrasi asinkron setelah seluruh data selesai disiapkan secara murni.

### 5. Melakukan spread akumulator `{ ...acc }` di dalam `.reduce()` berukuran besar

Mengembalikan `{ ...acc, [item.id]: item }` pada setiap iterasi `.reduce()` untuk puluhan ribu baris data memiliki kompleksitas waktu kuadratik `O(n^2)` karena seluruh kunci sebelumnya disalin ulang pada setiap elemen! Gunakan `Object.groupBy(...)`, `new Map(...)` dari tuple `.map(x => [x.id, x])`, atau `Object.fromEntries(...)` yang berjalan dalam waktu linear `O(n)`.

---

## Di dunia nyata

Dalam codebase layanan **NestJS 11** untuk **salon-melati-rekaan & studio-senja-rekaan**, pola pemrograman fungsional dan immutability hadir di tiga lapisan utama:

1. **Kalkulator Tarif, Diskon, dan Slot (Pure Domain Functions)**: Aturan harga multi-tenant, komisi staf salon, hingga potongan paket bundle studio foto dirangkai memakai currying (`terapkanDiskonCurry`), fungsi komposisi (`pipe2`), dan pipeline `filter/map/reduce` atas nominal integer `sen`. Karena bebas dependensi NestJS `@Injectable()`, setiap aturan tersebut lulus ratusan skenario unit test `node --test` dalam waktu kurang dari setengah detik di CI.
2. **Pemetaan DTO & Immutability Cache Konfigurasi**: Konfigurasi jam operasional dan fitur paket tenant yang dimuat saat startup aplikasi disimpan memakai objek beku berlapis `bekukanKonfigDalam(...)` (`readonly` + `Object.freeze`), sementara endpoint HTTP memakai `.map()` non-destruktif untuk membentuk payload JSON keluar tanpa mengubah entity Prisma maupun state cache bersama.
3. **Middleware, Interceptor, dan HOF Guard NestJS**: Konsep higher-order function menjadi mekanisme dasar di balik factory guard dan decorator NestJS—misalnya fungsi pembuat validator atau filter biaya minimum yang menangkap argumen konfigurasi via closure saat definisi route lalu mengevaluasinya di tiap HTTP request masuk.

```
Data Katalog Readonly / Konfigurasi Beku (Object.freeze + readonly)
  └─► Pure HOF Filter (buatFilterHargaMin) + map/filter/reduce
        └─► Komposisi Aturan Harga (terapkanDiskonCurry -> pipe2)
              └─► Respons DTO Baru via Non-Destructive Spread ('{ ... }')
```

Pendekatan ini menghadirkan tiga kemenangan langsung bagi tim backend **salon-melati-rekaan & studio-senja-rekaan**:
1. **Keamanan konkurensi asinkron di satu event loop**: ketika banyak permintaan `async/await` berbagi konfigurasi atau cache katalog yang sama, tidak ada coroutine yang tanpa sengaja mengubah array jadwal milik permintaan lain sementara promise sedang menunggu giliran database.
2. **Audit perubahan state yang mudah dilacak**: setiap transformasi tarif atau tag paket selalu menghasilkan objek baru terpisah sehingga komparasi sebelum-dan-sesudah di log audit (`sebelum` vs `sesudah`) selalu akurat hingga satu digit sen.
3. **Kesiapan pengujian unit murni**: logika penentu komisi dan diskon teruji dalam isolasi penuh hanya dengan `node:assert/strict` dan data literal sederhana, mempercepat siklus umpan balik setiap kali ada perubahan aturan promo bisnis baru.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini dengan memeriksa tipe memakai `tsc` serta `node --test`, lalu jalankan pengujian otomatis seluruhnya via `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Higher-Order & Pure Function (`hof-pure-function.ts`)**: Buat fungsi `buatPengali(faktor: number)` yang mengembalikan fungsi pengali, serta `terapkanDaftar(daftar: readonly number[], transform)` yang memetakan seluruh isi array tanpa mengubah array asal sedikit pun.
   *Kriteria selesai:* Masukan `[10, 20, 30]` dengan faktor `3` menghasilkan `[30, 60, 90]` sementara array asal tetap `[10, 20, 30]` dan lulus `node --test`. Pembanding: [Latihan 1](./solusi/latihan-1/hof-pure-function.ts) dan [test latihan 1](./solusi/latihan-1/hof-pure-function.test.ts).

2. **Latihan 2 · Agregasi Deklaratif `filter` + `map` + `reduce` (`map-filter-reduce.ts`)**: Implementasikan `totalTarifAktif(daftar: readonly BarisBooking[], tenant: string)` yang menghitung jumlah tarif `sen` khusus baris berstatus `aktif === true` milik tenant tertentu tanpa loop imperatif maupun mutasi.
   *Kriteria selesai:* Baris campuran aktif dan non-aktif pada tenant `'melati'` menghasilkan total yang tepat (`250_000`) dan lolos `tsc` serta `node --test`. Pembanding: [Latihan 2](./solusi/latihan-2/src/map-filter-reduce.ts) dan [test latihan 2](./solusi/latihan-2/test/map-filter-reduce.test.ts).

3. **Latihan 3 · Immutability Mendalam, Currying, dan `compose2` (`immutability-curry-pipe.ts`)**: Implementasikan `tambahOpsiBeku(draft, opsiBaru)` yang mengembalikan objek dan array `opsi` sama-sama berstatus `Object.freeze`, plus currying `buatPersenPotongan` dan fungsi komposisi kanan-ke-kiri `compose2(luar, dalam)`.
   *Kriteria selesai:* Array `awal.opsi` tetap tidak tersentuh, `Object.isFrozen(baru.opsi) === true`, dan `compose2((x) => x + 5_000, buatPersenPotongan(10))(100_000)` mengembalikan `95_000`. Pembanding: [Latihan 3](./solusi/latihan-3/src/immutability-curry-pipe.ts) dan [test latihan 3](./solusi/latihan-3/test/immutability-curry-pipe.test.ts).

4. **Latihan 4 · Aplikasi CLI Rekap Paket Tenant (`laporan-paket-cli.ts`)**: Implementasikan `rekapTenant(tenant)` menggunakan `filter`, `map`, dan `reduce` atas data paket, mencetak `REKAP_OK jumlah=... total=...` dengan exit code `0`, atau menulis pesan `TENANT_TIDAK_ADA=...` ke stderr dengan exit code `2`.
   *Kriteria selesai:* Input CLI `'melati'` mencetak `REKAP_OK jumlah=2 total=250000` (exit `0`), sedangkan `'asing'` keluar dengan kode `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/laporan-paket-cli.ts) dan [test latihan 4](./solusi/latihan-4/test/laporan-paket-cli.test.ts).

---

## Ringkasan

- Perlakukan fungsi sebagai nilai kelas satu (first-class citizen) dan bangun pabrik aturan domain melalui [higher-order function](../../../05-lampiran/glosarium.md#higher-order-function) serta [closure](../../../05-lampiran/glosarium.md#closure) yang bebas variabel mutable tersembunyi.
- Ekspresikan pengolahan data koleksi dengan `filter`, `map`, `reduce` (selalu sertakan nilai awal!) dan method array ES2023+ non-destruktif seperti `.toSorted()`, `.toReversed()`, dan `.with()`.
- Jaga [immutability](../../../05-lampiran/glosarium.md#immutability) dari dua arah sekaligus: tipe `readonly` / `readonly T[]` pada `tsc`, spread bersarang (`[...arr]`) saat memperbarui data, dan `Object.freeze` bertingkat pada objek konfigurasi bersama runtime.
- Pisahkan [pure function](../../../05-lampiran/glosarium.md#pure-function) deterministik di domain modul serta rangkai transformasi kompleks secara bersih menggunakan [currying](../../../05-lampiran/glosarium.md#currying) dan fungsi komposisi `pipe2` / `compose2`.
- Dalam praktik Node.js 26 dan NestJS 11, hindari method mutasi in-place seperti `.sort()`, `.reverse()`, atau spread akumulator O(n^2) di dalam `.reduce()` berskala besar; pilih `Object.groupBy`, `new Map(...)`, serta `.toSorted()` agar data aman dari efek samping lintas request asinkron sekaligus efisien memori.

---

## Referensi resmi

- [MDN Web Docs — Array Methods (`map`, `filter`, `reduce`, `toSorted`)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)
- [MDN Web Docs — `Object.freeze()` & Shallow Immutability](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/freeze)
- [MDN Web Docs — Closures & First-Class Functions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures)
- [TypeScript Handbook — More on Functions & `readonly` Array Types](https://www.typescriptlang.org/docs/handbook/2/functions.html)
- [Node.js Documentation — Test Runner (`node:test`)](https://nodejs.org/api/test.html)

---

← [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) →
