<!-- status:draft -->

# Modul 10 · Generics & null safety

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis fungsi, class, dan interface [generic](../../../05-lampiran/glosarium.md#generic) (`GudangCache<K, V>`, `ResponKatalog<T>`, `ambilProperti<T, K extends keyof T>`) di TypeScript 7 (`tsgo`) agar kode cache dan helper API bebas duplikasi maupun tipe `any`.
2. Membatasi parameter tipe dengan constraint `extends`, mengekstrak daftar nama properti objek secara statis via `keyof`, dan memanfaatkan operator tipe `typeof` untuk menyinkronkan nilai runtime dengan definisi tipe compile time.
3. Mengonfigurasi dan memahami dampak nyata `strictNullChecks` (`"strict": true`): membedakan nilai `null` vs `undefined`, memakai [optional chaining](../../../05-lampiran/glosarium.md#optional-chaining) (`?.`), serta memilih [nullish coalescing](../../../05-lampiran/glosarium.md#nullish-coalescing) (`??`) daripada operator `||` agar nilai `0` dan `""` yang sah tidak terhapus.
4. Menyempitkan tipe data mentah JSON menggunakan top type [unknown](../../../05-lampiran/glosarium.md#unknown), [type narrowing](../../../05-lampiran/glosarium.md#type-narrowing), custom [type guard](../../../05-lampiran/glosarium.md#type-guard) (`nilai is BookingVip`), serta bottom type [never](../../../05-lampiran/glosarium.md#never) untuk menjamin switch statement bersifat exhaustive.
5. Menggunakan utility types standar (`Partial`, `Pick`, `Omit`, `Record`, `Required`, `Readonly`) di proyek DTO NestJS secara idiomatik.
6. Membaca dan menulis pengantar [mapped type](../../../05-lampiran/glosarium.md#mapped-type) (`{ readonly [K in keyof T]: T[K] }`) dan [conditional type](../../../05-lampiran/glosarium.md#conditional-type) (`T extends ReadonlyArray<infer U> ? U : T`) secara bersih sesuai aturan `"erasableSyntaxOnly": true` Node.js 26.

---

## Konsep

Bayangkan payload webhook dan form reservasi di platform multi-tenant **salon-melati-rekaan** dan **studio-senja-rekaan**. Sebuah permintaan `PATCH` mengubah harga creambath tanpa mengirim ulang semua field layanan; input JSON dari aplikasi mitra membawa tipe acak (`unknown`) yang mungkin tidak berisi `ruangPrivat` atau mengirim biaya tambahan senilai `0` sen (bebas biaya, bukan kosong!); sementara endpoint respons API perlu membungkus hasil berbagai tipe entitas tanpa kehilangan intellisense dan keamanan properti.

Tanpa kekuatan sistem tipe generik dan null safety TypeScript, tim biasanya jatuh ke dua jebakan: menyalin tipe DTO `UpdateLayananDto` terpisah secara manual hingga lupa sinkron dengan entitas utama, atau memakai `any` dan operator `||` yang diam-diam menganggap harga `0` sebagai kosong lalu meledak `Cannot read properties of undefined` saat `catatanKhusus` bernilai `null` di production.

```
Sumber risiko bug tipe di API TypeScript / NestJS
   │
   ├──► Duplikasi DTO & akses key dinamis tanpa pengawasan
   │       └─► Generics <T, K extends keyof T> + Utility / Mapped / Conditional Types
   │
   ├──► Nilai absen (null / undefined) tercampur nilai sah 0 atau ""
   │       └─► strictNullChecks + optional chaining '?.' + nullish coalescing '??'
   │
   └──► Payload JSON eksternal / union bercabang belum diverifikasi
           └─► Top type 'unknown' -> custom type guard 'is' -> exhaustive switch 'never'
```

### 1. Generic Function, Class, Interface, Constraint `extends`, `keyof`, dan `typeof`

Generics memungkinkan kita menulis komponen yang parameternya berupa **tipe**, bukan nilai runtime. Di TypeScript:

- **Generic interface (`ResponKatalog<T>`)** membungkus bentuk respons standar API agar properti `data` selalu mengikuti entitas aktual yang dikembalikan layanan.
- **Generic class (`GudangCache<K extends string | number, V>`)** menerapkan constraint `extends` pada `K`: artinya key cache hanya boleh berupa `string` atau `number`, tidak boleh boolean atau objek acak tanpa identitas. Perhatikan bahwa di TypeScript 7 dengan `"erasableSyntaxOnly": true`, kita juga menggunakan field privat standar ECMAScript (`#peta`) daripada sintaks parameter property constructor (`private peta`) agar TypeScript dapat dijalankan langsung oleh Node.js 26 native [type stripping](../../../05-lampiran/glosarium.md#type-stripping).
- **Constraint antar-parameter tipe (`<T, K extends keyof T>`)**: Operator `keyof T` menghasilkan union literal seluruh nama properti tipe `T` (misalnya `'id' | 'nama' | 'hargaSen' | 'catatanKhusus'`). Dengan menulis `ambilProperti<T, K extends keyof T>(objek: T, kunci: K): T[K]`, compiler menolak pemanggilan `ambilProperti(layanan, 'alamatPalsu')` langsung saat pengetikan di editor sekaligus mengetahui tipe kembalian tepatnya (`T[K]`: jika `kunci === 'hargaSen'` maka hasilnya otomatis `number`, jika `'nama'` otomatis `string`).
- **Operator tipe `typeof` (level tipe vs runtime)**: Di konteks nilai JavaScript, `typeof x` mengembalikan string `'string'` atau `'object'`. Namun di konteks **anotasi tipe** TypeScript (`type KonfigurasiTarif = typeof DEFAULT_TARIF`), `typeof` mengekstrak bentuk tipe statis langsung dari konstanta runtime sehingga Anda tidak pernah menduplikasi definisi tipe yang sama dua kali.

### 2. `strictNullChecks`, `?.`, dan `??` vs `||`

Ketika `strictNullChecks` mati (perilaku warisan JS lama), `null` dan `undefined` dianggap sub-bagian sah dari **setiap** tipe (`const harga: number = null` dibiarkan lolos!). Untungnya sejak `"strict": true` menjadi default baku, `null` dan `undefined` terpisah tegas ke tipe tersendiri dan hanya boleh muncul jika tertulis eksplisit (`string | null | undefined` atau properti opsional `catatanKhusus?: string | null`).

Pada kondisi `strictNullChecks` aktif, dua operator yang paling sering dipakai bersama adalah:

- **Optional chaining (`?.`)**: Mengakses `layanan?.catatanKhusus?.trim()`. Jika `layanan` atau `catatanKhusus` bernilai `null`/`undefined`, rantai evaluasi berhenti seketika dengan hasil `undefined` tanpa melempar `TypeError`.
- **Nullish coalescing (`??`) versus OR logis (`||`)**: Operator `||` memeriksa sifat truthiness di JavaScript, sehingga menganggap `0`, `false`, dan string kosong `""` sama rusaknya dengan `null`! Pada domain reservasi **studio-senja-rekaan**, durasi tambahan atau biaya admin sebesar `0` sen adalah nilai yang sah (gratis). Jika Anda menulis `durasiInput || 45`, input valid `0` akan salah tertimpa menjadi `45`! Sebaliknya, `durasiInput ?? 45` **hanya** beralih ke nilai fallback `45` apabila sisi kirinya benar-benar `null` atau `undefined`.

### 3. Union, Intersection (`&`), `unknown`, `never`, dan Type Narrowing (`is`)

TypeScript memodelkan komposisi tipe menggunakan aljabar himpunan (set theory), bukan semata pewarisan kelas kaku:

| Konstruk | Arti Intuitif | Contoh & Fungsi di Backend |
| :--- | :--- | :--- |
| **Union (`A \| B`)** | Nilai salah satu dari tipe `A` atau `B` | `type BookingSlot = BookingReguler \| BookingVip` |
| **Intersection (`A & B`)** | Nilai harus memiliki seluruh anggota `A` sekaligus `B` | `type EntitasBeraudit = LayananTenant & { updatedAtIso: string }` |
| **Top type (`unknown`)** | Menerima semua nilai seperti `any`, tetapi **mengunci** akses properti sampai diperiksa | Tipe wajib untuk `JSON.parse`, webhook luar, dan parameter `catch (err: unknown)` |
| **Bottom type (`never`)** | Tipe himpunan kosong yang tak mungkin memiliki nilai nyata | Memastikan seluruh varian union ditangani tuntas (`exhaustiveness checking`) |

Untuk membuka nilai bertipe `unknown` atau memecah union `BookingSlot`, compiler menjalankan **[type narrowing](../../../05-lampiran/glosarium.md#type-narrowing)**: analisis kontrol alur kode yang mempersempit tipe secara bertahap lewat:

1. Pengecekan bawaan: `typeof x === 'string'`, `x instanceof Date`, `'ruangPrivat' in x`, atau pemeriksaan literal pembeda `switch (booking.jenis)` pada [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union).
2. **Custom [type guard](../../../05-lampiran/glosarium.md#type-guard) (type predicate `is`)**: Saat menerima JSON asing `payload: unknown` dari webhook mitra, kita menulis fungsi `function adalahBookingVip(nilai: unknown): nilai is BookingVip`. Tipe balik `nilai is BookingVip` bukan sekadar `boolean`; ia memberi garansi kepada compiler bahwa pada cabang `if (adalahBookingVip(payload))`, tipe `payload` berubah sah menjadi `BookingVip`.
3. **Exhaustiveness check dengan `never`**: Di cabang `default:` milik `switch (booking.jenis)`, meneruskan `booking` ke `pastikanTuntas(booking: never)` memastikan apabila besok tim menambah varian `'BOOKING_KORPORAT'` pada union `BookingSlot` lalu lupa memperbarui `switch`, **kompilasi TypeScript langsung gagal** tepat pada baris `default:` sebelum bug menyentuh server staging!

### 4. Utility Types Standar untuk DTO NestJS

Dalam backend NestJS + Prisma, menyalin ulang belasan field interface hanya untuk membuat DTO create, update `PATCH`, dan respons publik memicu ketidaksinkronan. TypeScript menyediakan tipe utilitas bawaan (utility types) yang dihitung murni pada saat compile time (0 byte kode JS saat runtime):

- **`Partial<T>`**: Mengubah seluruh properti `T` menjadi opsional (`?`), ideal dikombinasikan untuk endpoint `PATCH`.
- **`Required<T>`**: Kebalikan `Partial`, mewajibkan seluruh properti opsional menjadi harus ada.
- **`Readonly<T>`**: Menambahkan modifier `readonly` di level terluar agar state objek tidak dimutasi tidak sengaja.
- **`Pick<T, K>`**: Mengambil hanya subset field tertentu dari `T` (`Pick<LayananTenant, 'nama' | 'hargaSen' | 'catatanKhusus'>`).
- **`Omit<T, K>`**: Membuang field sensitif atau internal dari `T`, misalnya `Omit<LayananTenant, 'catatanKhusus'>` untuk respons publik.
- **`Record<K, V>`**: Membuat tipe kamus objek bertipe key ketat `K` dan nilai `V`, misalnya `Record<'salon-melati-rekaan' | 'studio-senja-rekaan', number>` — compiler akan menolak jika satu saja tenant terlupa dari tabel tarif!

### 5. Pengantar Mapped Type dan Conditional Type

Semua utility type bawaan di atas sebenarnya tidak ajaib; mereka dibangun dari dua primitif meta-pemrograman tipe TypeScript berikut:

- **[Mapped type](../../../05-lampiran/glosarium.md#mapped-type)**: Mengiterasi setiap key milik suatu objek dengan sintaks `[K in keyof T]` untuk membentuk tipe baru. Sebagai contoh, `type SnapshotBeku<T> = { readonly [K in keyof T]: T[K]; }` menyalin seluruh properti `T` lengkap dengan jenis nilainya sambil menambahkan perlindungan `readonly`. Anda bahkan dapat menambah atau menghapus modifier memakai awalan `+` atau `-`, seperti `{ -readonly [K in keyof T]-?: T[K] }` untuk menghapus baik `readonly` maupun sifat opsional `?` sekaligus dalam satu transformasi kompilasi!
- **[Conditional type](../../../05-lampiran/glosarium.md#conditional-type)**: Berfungsi seperti operator ternary `? :` di level tipe: `T extends ReadonlyArray<infer U> ? U : T`. Jika `T` cocok dengan pola array atau readonly array, kata kunci `infer U` menangkap tipe elemen di dalamnya (`U`), lalu mengembalikannya (`string` untuk `readonly string[]`); jika tidak, ia mengembalikan `T` apa adanya. Ketika conditional type diberi parameter tipe telanjang `T`, sifatnya **distributif** terhadap union: menerapkan `T extends null | undefined ? never : T` pada `'a' | null | 'b'` mengevaluasi tiap anggota satu per satu dan membuang `null` (persis cara kerja `NonNullable<T>` bawaan).

### 6. Sekilas Structural Typing dan Variance di TypeScript

Berbeda dengan C# yang mewajibkan penulisan manual `in`/`out` atau Java dengan `? extends`/`? super`, sistem tipe TypeScript menganut **structural typing** dan menghitung variance sebagian besar secara otomatis di compiler:

- **Nilai balik dan koleksi readonly (`ReadonlyArray<T>`) bersifat covariant**: `readonly BookingVip[]` dapat diserahkan ke parameter `readonly BookingSlot[]` karena kontraknya hanya membaca elemen.
- **Parameter callback fungsi bersifat contravariant** saat `"strict": true` (`strictFunctionTypes` aktif): sebuah handler `(b: BookingSlot) => void` yang sanggup menangani semua jenis booking aman diteruskan ke pemanggil yang mengharapkan `(b: BookingVip) => void`.
- **Menjaga mutasi**: selalu tandai parameter array helper memakai `readonly T[]` dan properti DTO memakai `readonly` apabila fungsi tersebut tidak berniat mengubah datanya. Selain mencegah mutasi tidak sengaja, modifier `readonly` juga langsung melonggarkan compatibility assignment subtype di TypeScript.

> [!IMPORTANT]
> **Di production:** Jangan pernah menggunakan `as TipeTertentu` (type assertion paksa) atau non-null assertion `!` (`objek!.nama`) untuk melewati pemeriksaan payload eksternal (request HTTP, webhook, atau respons API pihak ketiga). Type assertion membohongi compiler tanpa validasi runtime sedikit pun. Gunakan type guard eksplisit atau library schema validation seperti Zod/class-validator di boundary controller agar tipe statis selalu selaras dengan data runtime nyata.

> [!WARNING]
> **Jebakan:** Mengandalkan operator `||` untuk nilai numerik opsional seperti `harga`, `diskon`, atau `durasi` adalah sumber bug keuangan dan jadwal klasik di backend JavaScript/TypeScript. Karena `0 || 45` menghasilkan `45`, pelanggan yang berhak mendapat tarif `0` sen justru tertagih biaya penuh! Gunakan `??` secara konsisten di seluruh kode baru.

> [!NOTE]
> **Yang baru di versi berikutnya:** TypeScript 7 (`tsgo`, rewrite native compiler Go) mempertahankan semantik ketat `strictNullChecks`, narrowing berbasis kontrol alur, serta utility/mapped/conditional types dari TypeScript 5.x dengan kecepatan typechecking beberapa kali lebih tinggi pada proyek monorepo NestJS berskala besar. Bersama Node.js 26 native [type stripping](../../../05-lampiran/glosarium.md#type-stripping) dan `"erasableSyntaxOnly": true`, seluruh anotasi generik, utility type, mapped type, dan `type` guard `is` terhapus bersih ke spasi tanpa mengubah nomor baris eksekusi maupun memerlukan langkah build eksternal saat development dan testing (`node --test`).

---

## Praktik

Pada bagian praktik ini kita menyatukan seluruh konsep generics, `strictNullChecks`, narrowing, dan meta-tipe ke dalam proyek kecil domain **salon-melati-rekaan & studio-senja-rekaan** di folder `03-nestjs/bagian-1-bahasa-typescript/10-generics-dan-null-safety/kode/`.

Konfigurasi `package.json` minimal yang menjalankan `tsc --noEmit`, build `tsconfig.build.json`, eksekusi langsung file `.ts` di Node.js 26, dan unit test bawaan `node --test`:

```json
{
  "name": "belajar-modul-10-generics-null-safety",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-generik.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi `tsconfig.json` ketat untuk TypeScript 7 + Node.js 26:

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

### Modul domain generik & null-safe: `src/generik-dan-null.ts`

```ts
// File: src/generik-dan-null.ts
// 1. Entitas domain salon-melati-rekaan & studio-senja-rekaan
export interface LayananTenant {
  readonly id: string;
  readonly nama: string;
  readonly hargaSen: number;
  readonly catatanKhusus?: string | null;
}

export interface BookingReguler {
  readonly jenis: 'REGULER';
  readonly pelanggan: string;
  readonly durasiMenit: number;
}

export interface BookingVip {
  readonly jenis: 'VIP';
  readonly pelanggan: string;
  readonly ruangPrivat: string;
  readonly bonusMinuman: string | null;
}

export type BookingSlot = BookingReguler | BookingVip;

// 2. Generic interface + class + method dengan constraint & keyof
export interface ResponKatalog<T> {
  readonly ok: boolean;
  readonly data: T;
}

export class GudangCache<K extends string | number, V> {
  readonly #peta = new Map<K, V>();

  simpan(kunci: K, nilai: V): void {
    this.#peta.set(kunci, nilai);
  }

  ambil(kunci: K): V | undefined {
    return this.#peta.get(kunci);
  }
}

export function ambilProperti<T, K extends keyof T>(objek: T, kunci: K): T[K] {
  return objek[kunci];
}

// 3. Utility types + Mapped type + Conditional type dasar
export type PembaruanLayananDto = Partial<Pick<LayananTenant, 'nama' | 'hargaSen' | 'catatanKhusus'>>;
export type RingkasanPublikLayanan = Omit<LayananTenant, 'catatanKhusus'>;
export type TarifPerTenant = Record<'salon-melati-rekaan' | 'studio-senja-rekaan', number>;

export type SnapshotBeku<T> = {
  readonly [K in keyof T]: T[K];
};

export type EkstrakIsi<T> = T extends ReadonlyArray<infer U> ? U : T;

// 4. Null safety (strictNullChecks): ?? vs || + optional chaining
export function hitungDurasiEfektif(durasiInput: number | null | undefined, cadangan: number): number {
  // '??' hanya mengganti null/undefined, tidak membuang angka 0 yang sah seperti operator '||'
  return durasiInput ?? cadangan;
}

export function formatCatatanAman(layanan: LayananTenant | undefined): string {
  return layanan?.catatanKhusus?.trim() ?? 'TANPA_CATATAN';
}

// 5. Type narrowing: unknown, custom type guard (is), dan exhaustiveness never
export function adalahBookingVip(nilai: unknown): nilai is BookingVip {
  if (typeof nilai !== 'object' || nilai === null) {
    return false;
  }
  const kandidat = nilai as Record<string, unknown>;
  return (
    kandidat['jenis'] === 'VIP' &&
    typeof kandidat['pelanggan'] === 'string' &&
    typeof kandidat['ruangPrivat'] === 'string'
  );
}

export function pastikanTuntas(tidakTerduga: never): never {
  throw new Error(`Varian booking tidak dikenal: ${JSON.stringify(tidakTerduga)}`);
}

export function deskripsiBooking(booking: BookingSlot): string {
  switch (booking.jenis) {
    case 'REGULER':
      return `REG:${booking.pelanggan} (${booking.durasiMenit}m)`;
    case 'VIP': {
      const bonus = booking.bonusMinuman ?? 'Teh Hangat Standar';
      return `VIP:${booking.pelanggan} @ ${booking.ruangPrivat} [${bonus}]`;
    }
    default:
      return pastikanTuntas(booking);
  }
}
```

### Entrypoint demonstrasi CLI: `src/cli-generik.ts`

```ts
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
```

### Pengujian unit otomatis: `test/generik-dan-null.test.ts`

```ts
// File: test/generik-dan-null.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adalahBookingVip,
  ambilProperti,
  deskripsiBooking,
  formatCatatanAman,
  GudangCache,
  hitungDurasiEfektif,
  type LayananTenant,
} from '../src/generik-dan-null.ts';

describe('generik-dan-null Modul 10', () => {
  it('GudangCache dan ambilProperti menjaga keamanan tipe generik & keyof', () => {
    const cache = new GudangCache<string, LayananTenant>();
    const entri: LayananTenant = { id: 'SNJ-01', nama: 'Foto Keluarga', hargaSen: 500_000 };
    cache.simpan(entri.id, entri);
    const ditemukan = cache.ambil('SNJ-01');
    assert.ok(ditemukan);
    assert.equal(ambilProperti(ditemukan, 'nama'), 'Foto Keluarga');
  });

  it('hitungDurasiEfektif mempertahankan 0 dan mengganti null/undefined', () => {
    assert.equal(hitungDurasiEfektif(0, 60), 0);
    assert.equal(hitungDurasiEfektif(null, 60), 60);
    assert.equal(hitungDurasiEfektif(undefined, 60), 60);
    assert.equal(formatCatatanAman(undefined), 'TANPA_CATATAN');
  });

  it('adalahBookingVip menyempitkan unknown dan deskripsiBooking exhaustive', () => {
    const valid: unknown = {
      jenis: 'VIP',
      pelanggan: 'Dina',
      ruangPrivat: 'R-02',
      bonusMinuman: 'Matcha',
    };
    const tidakValid: unknown = { jenis: 'VIP', pelanggan: 123 };

    assert.equal(adalahBookingVip(valid), true);
    assert.equal(adalahBookingVip(tidakValid), false);
    if (adalahBookingVip(valid)) {
      assert.equal(deskripsiBooking(valid), 'VIP:Dina @ R-02 [Matcha]');
    }
  });
});
```

Jalankan perintah typechecking, test, dan program langsung dari folder `kode/`:

```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm start
```

Output yang dihasilkan `node ./src/cli-generik.ts`:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Generics & Null Safety TS ===
Generic keyof=Creambath Lidah Buaya | Cache=150000 sen
NullishCoalescing: nol=0 | null=45
CatatanAman=TANPA_CATATAN
TypeGuard=VIP:Tari Kusuma @ Suite Anggrek [Teh Hangat Standar]
UtilityMappedCond: Melati=175000 | Senja=250000 | Cond=SESI_19_00
```

Perhatikan impor tipe eksplisit menggunakan `import { ..., type LayananTenant, type SnapshotBeku }`: di bawah flag `"verbatimModuleSyntax": true`, sintaks `type` memastikan Node.js 26 langsung memangkas impor tipe tersebut ketika memuat modul `.ts` tanpa error modul runtime.

Begitu pula pada implementasi `GudangCache<K, V>`, pemakaian field privat asli ECMAScript `#peta` memastikan enkapsulasi benar-benar terjaga sampai runtime JavaScript tanpa memicu error `erasableSyntaxOnly` (berbeda dari parameter property `private peta` yang dulu membutuhkan sintaks khusus TypeScript saat runtime). Pada baris kedua hasil CLI (`NullishCoalescing: nol=0 | null=45`), terlihat jelas operator `??` menjaga masukan valid `0` tetap utuh sekaligus menyelamatkan nilai `null` dengan fallback `45`. Sementara di baris keempat (`TypeGuard=VIP:...`), fungsi predicate `adalahBookingVip(payloadAsing)` terlebih dahulu mengecek `typeof nilai === 'object' && nilai !== null` sebelum memvalidasi field satu per satu sehingga runtime V8 tidak akan pernah menemui `Cannot read properties of null`.

---

## Konvensi & best practice production

1. **Aktifkan `"strict": true` bersama `"verbatimModuleSyntax": true` dan `"erasableSyntaxOnly": true`.** Dengan kombinasi ini, `strictNullChecks`, `useUnknownInCatchVariables`, dan `strictFunctionTypes` bekerja maksimal sekaligus menjamin seluruh tipe murni compile time bersih terhapus saat runtime.
2. **Gunakan `unknown` pada seluruh batas input eksternal (`JSON.parse`, request webhook, `err: unknown`), lalu persempit dengan type guard.** Jangan pernah melonggarkan parameter ke `any` hanya demi mempercepat penulisan kode.
3. **Selalu pilih `??` daripada `||` untuk fallback nilai opsional (`number`, `string`, `boolean`).** Pola ini melindungi aplikasi dari bug silent override atas angka `0` maupun boolean `false`.
4. **Derivasi tipe DTO memakai utility types (`Partial`, `Pick`, `Omit`, `Record`) dari model sumber kebenaran tunggal.** Ketika skema entitas domain berubah, seluruh DTO turunan langsung ikut terperiksa oleh compiler di seluruh endpoint API.
5. **Lindungi setiap `switch` pada union domain dengan helper `never` di cabang `default`.** Compiler langsung memperingatkan seluruh tempat di aplikasi bila ada varian baru yang belum ditangani.
6. **Tambahkan parameter tipe default (seperti `interface ResponKatalog<T = unknown>`) bila parameter generik pada utility API tidak selalu perlu ditulis eksplisit oleh pemanggil**, sambil menandai koleksi parameter helper memakai `readonly T[]` untuk menjaga integritas data.
7. **Jaga kedalaman komposisi mapped dan conditional type agar tetap mudah dibaca manusia serta ringan bagi language server IDE.** Jika sebuah tipe DTO membutuhkan empat lapis conditional type bertingkat hingga pesan error compiler sulit dipahami tim junior, pecah menjadi beberapa `type` alias bernamakan deskriptif.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `any` dan type assertion paksa `as` pada input jaringan

```ts
// Pseudo-code (salah — melewati validasi runtime, rentan meledak saat field ternyata hilang)
function prosesWebhook(body: any): string {
  const vip = body as BookingVip;
  return vip.ruangPrivat.toUpperCase(); // Crash bila body bukan objek VIP!
}
```

Casting `body as BookingVip` tidak memverifikasi apa pun di runtime V8. Gantilah parameter menjadi `unknown` lalu gunakan type guard (`adalahBookingVip(body)`) sebelum mengakses propertinya.

### 2. Menggunakan non-null assertion `!` (`layanan!.nama`) tanpa jaminan

Operator `!` di TypeScript memiliki penyakit yang sama dengan C#: ia membungkam `strictNullChecks` tanpa menaruh satu baris pun pemeriksaan di JavaScript hasil kompilasi. Jika `cache.ambil(id)` mengembalikan `undefined`, ekspresi `cache.ambil(id)!.nama` langsung melempar `TypeError: Cannot read properties of undefined` ke sistem HTTP. Simpan hasil ke variabel lokal lalu gunakan `if (!entri)` atau optional chaining `?.` dengan `??`.

### 3. Menganggap `||` aman sebagai nilai default angka atau teks opsional

Menulis `const durasi = input.durasiMenit || 60;` membuat input `0` ditimpa menjadi `60`, dan menulis `const diskon = kupon.persen || 0;` menyembunyikan potensi kesalahan boolean maupun empty string. Gunakan nullish coalescing (`??`) supaya hanya `null` dan `undefined` yang memicu fallback.

### 4. Mencampur tipe runtime dengan deklarasi yang melanggar erasable syntax

Pada TypeScript 7 di atas Node.js 26 native type stripping, menghindari konstruksi lama seperti `namespace`, decorator metadata lama yang mengubah struktur nilai tanpa standar eksplisit, atau `enum` runtime yang menghasilkan objek IIFE di bytecode JavaScript sangatlah krusial. Memakai `export type ...` bersama union string literal (`'REGULER' | 'VIP'`) dan field privat ECMAScript `#peta` memastikan seluruh definisi tipe berjejak nol byte di runtime V8, tetap kompatibel dengan `"erasableSyntaxOnly": true`, serta dapat langsung dieksekusi oleh `node` tanpa langkah transpilasi tambahan saat menjalankan pengujian unit.

---

## Di dunia nyata

Dalam layanan **NestJS 11** untuk **salon-melati-rekaan** dan **studio-senja-rekaan**, pola modul ini menyatu ke alur request harian:

1. **DTO dan Endpoint Controller (`Pick`, `Omit`, `Partial`)**: Entitas katalog yang memiliki properti internal seperti catatan staf atau tarif modal diturunkan lewat `Omit<LayananTenant, 'catatanKhusus'>` menjadi tipe respons publik yang pasti tidak membocorkan catatan sensitif, sementara endpoint `PATCH /layanan/:id` memakai tipe `Partial<Pick<...>>` sehingga hanya properti yang dizinkan saja yang boleh diperbarui.
2. **Webhook Mitra & Boundary Parsing (`unknown` + Type Guard `is`)**: Saat gateway pembayaran mengirim callback asinkron, controller menerima payload sebagai `unknown`, menyaringnya lewat type guard atau validator skema sebelum meneruskannya ke domain service. Dengan cara ini, lapisan bisnis murni selalu menerima tipe bersih tervalidasi dan tidak perlu dipenuhi pemeriksaan defensif `typeof` berulang-ulang di setiap fungsi helper.
3. **Exhaustive Switch (`never`) untuk Status Pemesanan**: Setiap mesin status reservasi (`'MENUNGGU' | 'TERKONFIRMASI' | 'SELESAI' | 'DIBATALKAN'`) menggunakan `switch` dengan jaring `never`, sehingga penambahan status baru seperti `'KADALUARSA'` memaksa compiler memandu engineer memperbarui seluruh handler notifikasi, refund, dan kalkulasi komisi secara tuntas.

```
Request HTTP / Webhook Masuk (payload: unknown)
  └─► Boundary Validation & Type Guard ('is') -> BookingVip | UpdateLayananDto
        └─► Service Domain (GudangCache<K, SnapshotBeku<T>>)
              ├─ Fallback nilai aman memakai '??' (biaya 0 sen tetap terlindungi)
              ├─ Switch berujung helper 'never' (kompilasi gagal bila varian union kurang)
              └─► Respons controller tipe 'ResponKatalog<RingkasanPublikLayanan>' (Omit field internal)
```

Penerapan penuh fitur TypeScript 7 ini membuat codebase **salon-melati-rekaan & studio-senja-rekaan** tetap gesit dikembangkan dengan nol boilerplate ganda saat runtime di Node.js 26, sementara seluruh kesalahan kontrak tipe dan skenario `null`/`undefined` terhenti langsung di meja developer saat pengetikan kode maupun langkah CI `tsc --noEmit`.

---

## Latihan

Kerjakan keempat latihan mandiri berikut dengan memeriksa tipe memakai `tsc` serta menjalankan `node --test`, lalu verifikasi otomatis seluruhnya memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Generic function dengan constraint `keyof` (`generic-constraint-keyof.ts`)**: Implementasikan `petakanKolom<T extends object, K extends keyof T>(daftar: readonly T[], kunci: K): Array<T[K]>` yang mengekstrak satu kolom dari array objek dengan jaminan tipe penuh dari compiler.
   *Kriteria selesai:* Pemanggilan `petakanKolom(data, 'kode')` dan `petakanKolom(data, 'hargaSen')` menghasilkan array bertipe spesifik dan lulus `node --test`. Pembanding: [Latihan 1](./solusi/latihan-1/generic-constraint-keyof.ts) dan [test latihan 1](./solusi/latihan-1/generic-constraint-keyof.test.ts).

2. **Latihan 2 · Type narrowing `unknown`, custom type guard `is`, `??`, dan `never` (`narrowing-type-guard.ts`)**: Buat `adalahPaketStudio(nilai: unknown): nilai is PaketStudio`, `ambilBiayaTambahan(paket)` menggunakan `??` agar biaya tambahan `0` sen tetap dipertahankan sebagai `0`, dan `formatStatusSlot(status)` dengan pengecekan tuntas `never`.
   *Kriteria selesai:* Seluruh uji unit memeriksa bahwa input `biayaTambahanSen: 0` kembali `0`, sedangkan `null` menjadi `50_000`. Pembanding: [Latihan 2](./solusi/latihan-2/src/narrowing-type-guard.ts) dan [test latihan 2](./solusi/latihan-2/test/narrowing-type-guard.test.ts).

3. **Latihan 3 · Utility, Mapped, dan Conditional Types (`utility-mapped-conditional.ts`)**: Definisikan `UpdateProfilDto` (`Partial<Pick<...>>`), `PublikCabang` (`Omit<...>`), `PetaAktif` (`Record<...>`), mapped type `BekukanSemua<T>`, serta conditional type `EkstrakSukses<T>` menggunakan `infer D`.
   *Kriteria selesai:* Fungsi `gabungProfilPublik` menggabungkan pembaruan parsial secara immutable tanpa merusak field lain dan lulus `tsc` + `node --test`. Pembanding: [Latihan 3](./solusi/latihan-3/src/utility-mapped-conditional.ts) dan [test latihan 3](./solusi/latihan-3/test/utility-mapped-conditional.test.ts).

4. **Latihan 4 · Simulator CLI Katalog Null-Safe (`katalog-cli.ts`)**: Implementasikan `cariTarifSen(kode)` memakai lookup `Object.hasOwn` yang mengembalikan `number | null`, lalu hubungkan ke CLI yang membaca `process.argv[2]`.
   *Kriteria selesai:* Argumen `'MLT-CUT'` mencetak `TARIF_OK=125000` (exit code `0`), sedangkan kode asing menulis `LAYANAN_TIDAK_ADA=...` ke stderr dan keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/katalog-cli.ts) dan [test latihan 4](./solusi/latihan-4/test/katalog-cli.test.ts).

---

## Ringkasan

- Generics (`<T, K extends keyof T>`) dan utility types (`Partial`, `Pick`, `Omit`, `Record`) menghilangkan duplikasi DTO sambil menjaga keterkaitan penuh antara model domain dan lapisan HTTP.
- Aktifkan `"strict": true` (`strictNullChecks`) dan gunakan `??` beserta `?.` alih-alih `||` atau `!` agar nilai `0`, `false`, dan string kosong yang valid tidak tertukar dengan data absen.
- Perlakukan data eksternal sebagai [unknown](../../../05-lampiran/glosarium.md#unknown), persempit memakai [type narrowing](../../../05-lampiran/glosarium.md#type-narrowing) dan custom [type guard](../../../05-lampiran/glosarium.md#type-guard) (`is`), serta gunakan bottom type [never](../../../05-lampiran/glosarium.md#never) di `switch` agar penambahan kasus union baru langsung terdeteksi compiler.
- [Mapped type](../../../05-lampiran/glosarium.md#mapped-type) dan [conditional type](../../../05-lampiran/glosarium.md#conditional-type) (`infer`) melengkapi transformasi tipe compile time berjejak nol byte di runtime Node.js 26.

---

## Referensi resmi

- [TypeScript Handbook — Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- [TypeScript Handbook — Narrowing & Type Predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TypeScript Handbook — Utility Types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [TypeScript Handbook — Mapped Types & Conditional Types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html)
- [TypeScript TSConfig Reference — `strictNullChecks` & `erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/#strictNullChecks)

---

← [09 · Error handling](../09-error-handling/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) →
