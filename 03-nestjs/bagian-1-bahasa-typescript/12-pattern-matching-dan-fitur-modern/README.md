<!-- status:draft -->

# Modul 12 · Pattern matching & fitur modern

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membangun percabangan pola yang dijamin tuntas oleh compiler menggunakan [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union) dan helper exhaustiveness berbasis tipe [never](../../../05-lampiran/glosarium.md#never) pada TypeScript 7.
2. Mengamankan data eksternal `unknown` menggunakan custom [type guard](../../../05-lampiran/glosarium.md#type-guard) (`nilai is Tipe`) maupun [assertion function](../../../05-lampiran/glosarium.md#assertion-function) (`asserts nilai is number`) yang menghentikan eksekusi bila kontrak dilanggar.
3. Memanfaatkan operator [satisfies](../../../05-lampiran/glosarium.md#satisfies) untuk memverifikasi kesesuaian skema konfigurasi tanpa menghilangkan ketelitian tipe literal spesifik yang sudah disimpulkan compiler.
4. Merancang kontrak string terstruktur secara statis memakai [template literal type](../../../05-lampiran/glosarium.md#template-literal-type) (`${TenantKode}:${AksiBooking}`) agar kesalahan ketik event maupun rute langsung tertangkap di editor.
5. Menjelaskan perbedaan fundamental antara **experimental decorators** (`experimentalDecorators: true` + `emitDecoratorMetadata: true` sebagai fondasi refleksi NestJS) dengan **TC39 Standard Stage 3 Decorators**, termasuk implikasinya terhadap kompatibilitas [type stripping](../../../05-lampiran/glosarium.md#type-stripping) di Node.js 26.

---

## Konsep

Saat mengelola logika booking serta integrasi event di **salon-melati-rekaan** dan **studio-senja-rekaan**, bahasa TypeScript tidak mempunyai sintaks pernyataan `switch (obj) { case Record(...) }` bertipe runtime layaknya Java 25 atau C# 14. Mengapa? Karena semua interface dan alias tipe TypeScript lenyap di JS runtime! Sebagai gantinya, TypeScript memodelkan pattern matching dan validasi konfigurasi modern lewat komposisi aljabar tipe yang sangat kuat di compile time: **discriminated union + `never`**, **assertion functions**, **template literal types**, dan **`satisfies`**—sembari mengandalkan fitur standar atau transformasi decorator untuk menempelkan metadata runtime pada framework seperti NestJS.

```
Sistem Pola & Fitur Modern TypeScript 7 + Node.js 26
   │
   ├──► Lapisan Statis Erasable (0 byte saat runtime Node.js 26)
   │       ├─► Discriminated Union ('SLOT_DIPESAN' | 'SLOT_DIBATALKAN') + Exhaustive 'never'
   │       ├─► Type Guard ('is') & Assertion Function ('asserts nilai is number')
   │       ├─► Template Literal Types ('salon-melati-rekaan:BOOKING_BARU')
   │       └─► Operator 'satisfies' (cek struktur, jaga tipe literal tetap sempit)
   │
   └──► Lapisan Transformasi Runtime (Membutuhkan langkah kompilasi tsc / SWC)
           ├─► TC39 Standard Stage 3 Decorators (ClassDecoratorContext) — Modul demo terpisah
           └─► Experimental Decorators + emitDecoratorMetadata (Fondasi DI Container NestJS)
```

### 1. Discriminated Union dan Exhaustive Check (`never`)

Pola paling idiomatik di TypeScript untuk menggantikan `sealed interface` + `switch` pattern matching adalah **[discriminated union](../../../05-lampiran/glosarium.md#discriminated-union)**: menyatukan beberapa tipe objek yang memiliki satu properti pembeda berjenis literal string unik (`tipe: 'SLOT_DIPESAN' | 'SLOT_DIBATALKAN'`).

Begitu Anda memeriksa `switch (ev.tipe)`, mesin [type narrowing](../../../05-lampiran/glosarium.md#type-narrowing) TypeScript langsung memisahkan struktur properti tiap cabang (`ev.nilaiSen` hanya boleh dibaca pada cabang `'SLOT_DIPESAN'`, dan `ev.alasan` hanya pada cabang `'SLOT_DIBATALKAN'`). Untuk memastikan seluruh kasus tidak mungkin ada yang terlewat di masa mendatang, akhiri cabang `default:` dengan memanggil fungsi berparameter **[never](../../../05-lampiran/glosarium.md#never)** (`pastikanTuntas(ev)`). Jika besok tim menambah varian `'SLOT_DIUBAH'` pada `EventPlatform` lalu lupa memperbarui `switch` di modul notifikasi WhatsApp, compiler seketika menghentikan build karena tipe `'SLOT_DIUBAH'` gagal dimasukkan ke parameter `never`!

### 2. Type Guard (`is`) vs Assertion Function (`asserts`)

Baik custom [type guard](../../../05-lampiran/glosarium.md#type-guard) maupun [assertion function](../../../05-lampiran/glosarium.md#assertion-function) bertugas mempersempit variabel `unknown` di runtime sekaligus membuktikan tipenya kepada compiler, tetapi pola pemakaian keduanya berbeda tajam:

| Dimensi | Type Guard (`x is T`) | Assertion Function (`asserts x is T`) |
| :--- | :--- | :--- |
| **Nilai balik saat gagal** | Mengembalikan boolean `false` dengan tenang | **Melempar exception** (`throw new RangeError(...)`) |
| **Gaya pemakaian** | Di dalam percabangan `if (adalahEventBooking(x)) { ... }` | Pemanggilan pernyataan langsung di awal fungsi (`assertNominalPositif(val);`) |
| **Sisa blok sesudahnya** | Hanya berlaku di dalam cabang `if` yang benar | Mempersempit tipe `val` menjadi `T` **sepanjang sisa blok setelah pemanggilan** |
| **Kegunaan ideal** | Memilih rute, memfilter array `[...].filter(guard)`, parsing opsional | Guard prasyarat (fail-fast invariants) dan validasi input wajib pada test maupun service |

Satu aturan teknis wajib dari compiler `tsc` (`tsgo`) saat menulis assertion function: fungsi dengan return type `asserts ...` **wajib** dideklarasikan memakai kata kunci `function namaFungsi(...)` biasa atau bertipe anotasi fungsi eksplisit—jangan mengandalkan fungsi panah anonim yang inferensi tipenya ambigu! Selain itu, tipe hasil assertion harus tetap mematuhi batasan penghapusan tipe (zero type-stripping break); seluruh deklarasi `asserts` dan `is` di TypeScript sepenuhnya bersifat erasable di Node.js 26.

### 3. Operator `satisfies` vs Anotasi Tipe `: Tipe`

Bayangkan Anda menyimpan tabel konfigurasi per tenant `KONFIG_TENANT`. Sebelum TypeScript 4.9, tim selalu menghadapi dilema berikut:
- Bila menulis `const KONFIG: Record<TenantKode, KonfigTenant> = { ... };`, Anda memang mendapat validasi bahwa seluruh tenant hadir dan field `jalurNotif` valid. Sayangnya, informasi literal detail **hilang melebar**: ketika mengakses `KONFIG['salon-melati-rekaan'].maksSlotPerJam`, TypeScript hanya tahu nilainya bertipe `number` umum (bukan literal `6`), dan `KONFIG['salon-melati-rekaan'].jalurNotif` melebar menjadi `'WA' | 'EMAIL'` (bukan `'WA'`).
- Sebaliknya bila memakai `as const` tanpa tipe target, tidak ada yang mencegah Anda salah ketik kunci objek `sallon-melati-rekaan` sampai propertinya diakses jauh di file lain!

Operator **[`satisfies`](../../../05-lampiran/glosarium.md#satisfies)** memberi kedua manfaat sekaligus tanpa kompromi:

```ts
export const KONFIG_TENANT = {
  'salon-melati-rekaan': { aktif: true, maksSlotPerJam: 6, jalurNotif: 'WA' },
  'studio-senja-rekaan': { aktif: true, maksSlotPerJam: 3, jalurNotif: 'EMAIL' },
} as const satisfies Record<TenantKode, KonfigTenant>;
```

Compiler tetap mengecek apakah bentuk objek cocok dengan kontrak `Record<TenantKode, KonfigTenant>` (typo nama kunci tenant maupun kesalahan nilai properti langsung ditolak), tetapi tetap mempertahankan tipe literal spesifik `'WA'` dan `6` untuk pemanggil (`const jalurMelati: 'WA' = KONFIG_TENANT['salon-melati-rekaan'].jalurNotif`).

### 4. Template Literal Types (`${Tenant}:${Aksi}`)

**[Template literal type](../../../05-lampiran/glosarium.md#template-literal-type)** meminjam sintaks backtick JavaScript untuk membentuk kombinasi tipe string secara kartesian pada saat kompilasi! Jika `TenantKode = 'salon-melati-rekaan' | 'studio-senja-rekaan'` dan `AksiBooking = 'BOOKING_BARU' | 'BOOKING_BATAL'`, maka:

```ts
export type NamaEventDomain = `${TenantKode}:${AksiBooking}`;
```

otomatis memperluas menjadi union empat string literal pasti: `'salon-melati-rekaan:BOOKING_BARU' | 'salon-melati-rekaan:BOOKING_BATAL' | 'studio-senja-rekaan:BOOKING_BARU' | 'studio-senja-rekaan:BOOKING_BATAL'`. Anda juga dapat memadukannya dengan intrinsic string manipulation types bawaan TypeScript (`Uppercase<S>`, `Lowercase<S>`, `Capitalize<S>`, `Uncapitalize<S>`) untuk menormalkan nama event, nama header HTTP, atau segmen rute API (`/api/${Tenant}/${Modul}`). Lebih jauh lagi, template literal types bahkan dapat dipasangkan bersama `infer` di dalam conditional type (`type EkstrakTenant<E> = E extends \`${infer T}:${string}\` ? T : never;`) guna mengekstrak nama tenant langsung dari nama topik atau path endpoint saat kompilasi tanpa mengeksekusi regex satu baris pun!

### 5. Decorator: Experimental (Fondasi NestJS) vs Standar TC39 (dan Hubungannya dengan Node.js 26)

Mengapa materi ini memisahkan file decorator dari jalur eksekusi langsung Node.js 26? Di ekosistem TypeScript modern, ada **dua sistem decorator yang tidak saling kompatibel** sekaligus satu kendala runtime penting:

| Aspek Perbandingan | Experimental Decorators (`tsconfig`: `experimentalDecorators`) | TC39 Standard Stage 3 Decorators (TS 5.0+ / TS 7) |
| :--- | :--- | :--- |
| **Opsi `tsconfig.json`** | Wajib menyalakan `"experimentalDecorators": true` (sering + `"emitDecoratorMetadata": true`) | Aktif otomatis ketika `"experimentalDecorators"` mati (`false` / tidak diset) |
| **Konteks & Metadata DI** | Menerima `(target, propertyKey, descriptor)` dan menyuntik `Reflect.defineMetadata` otomatis untuk constructor parameter DI! | Menerima argumen kedua `context: ClassDecoratorContext` / `ClassMethodDecoratorContext`; tidak memiliki parameter decorator maupun `emitDecoratorMetadata` |
| **Pemakaian di NestJS 11** | **Wajib dipakai di NestJS** karena `@Controller()`, `@Injectable()`, `@Get()`, dan autowiring constructor class service sangat bergantung pada `emitDecoratorMetadata` | Belum bisa menggantikan DI otomatis NestJS karena tidak memancarkan metadata tipe parameter constructor tanpa plugin/compiler transform terpisah |
| **Kompatibilitas Node.js 26 Native Type Stripping** | **Ditolak!** Node 26 native hanya menghapus sintaks bertanda erasable (`erasableSyntaxOnly: true`), bukan memodifikasi runtime class lewat `@decorator` | **Ditolak** oleh native Node 26 type stripping & `erasableSyntaxOnly: true` — wajib dikompilasi ke JS lewat `tsc` (`erasableSyntaxOnly: false`), SWC, atau Nest CLI build sebelum dijalankan! |

Mengapa mekanisme `emitDecoratorMetadata` di sistem decorator eksperimental begitu menentukan bagi NestJS 11? Saat Anda menuliskan constructor seperti `constructor(private readonly bookingSvc: BookingService) {}` di sebuah controller NestJS, tipe parameter `BookingService` adalah informasi statis TypeScript yang normalnya terhapus ketika berubah ke JavaScript. Ketika `"emitDecoratorMetadata": true` menyala dan kelas diberi `@Injectable()` / `@Controller()`, compiler menyisipkan pemanggilan `Reflect.metadata("design:paramtypes", [BookingService])` ke hasil JS-nya sehingga DI container NestJS tahu class apa yang harus disuntikkan saat runtime. Di sisi lain, decorator standar **TC39 Stage 3** kini memperkenalkan properti `Symbol.metadata` (`context.metadata`) serta `context.addInitializer(...)` yang lebih terstruktur dan aman lintas alat build ECMAScript modern (termasuk untuk membungkus method logging atau registrasi kelas terpisah seperti contoh di folder praktik).

Karena sifat transformasi runtime tersebut, pada latihan praktik di bawah ini kita menjalankan seluruh kode erasable (`pola-modern.ts`, `cli-pola.ts`) langsung melalui type stripping native Node 26 (`"erasableSyntaxOnly": true`), sedangkan contoh **TC39 Standard Decorator (`src-decorators/decorator-tc39.ts`)** dikompilasi lebih dulu dengan konfigurasi khusus `tsconfig.decorators.json` ke folder `./dist/decorators/` sebelum dieksekusi oleh Node.

### Membandingkan Pattern Matching TypeScript vs C# / Java

Perbedaan arsitektur antar-bahasa penting dipahami ketika Anda berpindah antar-proyek di tim backend multi-stack:

| Fitur Pola | C# 14 / Java 25 | TypeScript 7 + Node.js 26 |
| :--- | :--- | :--- |
| **Identitas tipe di runtime** | Utuh di CLR / JVM (`is OrderReguler`, `instanceof TransferValas`) | Tipe statis dihapus saat kompilasi — harus memakai field literal pembeda (`tipe: 'SLOT_DIPESAN'`) atau validasi properti via `typeof` / `in` |
| **Ekspresi `switch` return** | `switch expression` (`=>` / `->`) langsung menghasilkan nilai | `switch` masih berbentuk statement di JS, sehingga biasanya dibungkus di dalam helper function `formatRingkasanEvent(...)` |
| **Jaminan kelengkapan** | Compiler cek cabang subkelas / `sealed interface` | Exhaustiveness diperiksa statis oleh compiler lewat parameter fungsi `never` di cabang `default:` |

Walaupun library pihak ketiga seperti `ts-pattern` populer dipakai untuk meniru sintaks ekspresi pencocokan bertingkat di TypeScript, untuk mayoritas layanan backend NestJS memadukan **discriminated union**, `switch` helper berpenutup `never`, `satisfies`, dan type guard kustom jauh lebih ringan: nol ukuran dependency ekstra di container serta nol overhead runtime di V8!

> [!IMPORTANT]
> **Di production:** Pada proyek aplikasi **NestJS 11** nyata yang mengandalkan `@Injectable()`, `@Controller()`, dan injeksi constructor, Anda wajib membangun proyek memakai `nest build` / `tsc` / SWC dengan flag `"experimentalDecorators": true` dan `"emitDecoratorMetadata": true`. Sebaliknya, pada library domain murni atau CLI script tanpa NestJS DI di Node.js 26, pertahankan `"erasableSyntaxOnly": true` tanpa decorator agar seluruh berkas `.ts` dapat dieksekusi maupun dites instan dengan `node --test` tanpa langkah kompilasi!

> [!WARNING]
> **Jebakan:** Banyak tim salah mengira anotasi `: Record<string, KonfigTenant>` identik dengan `satisfies Record<string, KonfigTenant>`. Padahal, `: Record<string, ...>` menimpa inferensi literal sehingga autocomplete seluruh nama kunci hilang ke tipe `string` bebas dan nilai literal menyusut ke tipe umum! Gunakan `satisfies` bila Anda ingin mengecek tipe sekaligus mempertahankan kunci dan nilai literal eksak.

> [!NOTE]
> **Yang baru di versi berikutnya:** **TypeScript 7 (`tsgo`)** mendukung sepenuhnya TC39 Stage 3 Decorators maupun legacy `experimentalDecorators` saat melakukan kompilasi JS (`emit`), sembari terus mengetatkan diagnosis kesalahan di sekitar `satisfies` dan template literal types berskala besar dengan performa type-checking native paralel. Sementara itu di Node.js 26+, pembedaan antara file erasable murni (`--experimental-strip-types` yang kini aktif default!) dengan kode transformasi seperti decorator dan `enum` terus dijaga secara tegas oleh flag `"erasableSyntaxOnly": true`.

---

## Praktik

Pada latihan utama ini kita membangun dua bagian kode praktik **salon-melati-rekaan & studio-senja-rekaan** di `03-nestjs/bagian-1-bahasa-typescript/12-pattern-matching-dan-fitur-modern/kode/`: jalur erasable utama di `src/` (`pola-modern.ts` & `cli-pola.ts`) plus demo TC39 Standard Decorators di `src-decorators/decorator-tc39.ts`.

Konfigurasi `package.json`:

```json
{
  "name": "belajar-modul-12-pattern-matching-modern",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "build:decorators": "tsc -p tsconfig.decorators.json",
    "start": "node ./src/cli-pola.ts",
    "start:decorators": "node ./dist/decorators/decorator-tc39.js",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi utama `tsconfig.json` (ketat erasable untuk eksekusi native `.ts`):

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

Konfigurasi khusus kompilasi decorator `tsconfig.decorators.json`:

```json
{
  "compilerOptions": {
    "target": "es2022",
    "lib": ["esnext"],
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true,
    "erasableSyntaxOnly": false,
    "verbatimModuleSyntax": true,
    "noEmit": false,
    "outDir": "./dist/decorators",
    "rootDir": "./src-decorators",
    "skipLibCheck": true
  },
  "include": ["src-decorators/**/*.ts"]
}
```

### Modul domain pola modern: `src/pola-modern.ts`

```ts
// File: src/pola-modern.ts
// 1. Template literal types untuk menyusun kombinasi nama event & rute secara aman tipe
export type TenantKode = 'salon-melati-rekaan' | 'studio-senja-rekaan';
export type AksiBooking = 'BOOKING_BARU' | 'BOOKING_BATAL';
export type NamaEventDomain = `${TenantKode}:${AksiBooking}`;

export interface KonfigTenant {
  readonly aktif: boolean;
  readonly maksSlotPerJam: number;
  readonly jalurNotif: 'WA' | 'EMAIL';
}

// 2. Operator 'satisfies': memvalidasi kontrak KonfigTenant TANPA melebar ke tipe umum
export const KONFIG_TENANT = {
  'salon-melati-rekaan': { aktif: true, maksSlotPerJam: 6, jalurNotif: 'WA' },
  'studio-senja-rekaan': { aktif: true, maksSlotPerJam: 3, jalurNotif: 'EMAIL' },
} as const satisfies Record<TenantKode, KonfigTenant>;

// 3. Discriminated union + exhaustiveness 'never' + type guard 'is' + assertion function
export type EventPlatform =
  | { readonly tipe: 'SLOT_DIPESAN'; readonly eventKey: NamaEventDomain; readonly nilaiSen: number }
  | { readonly tipe: 'SLOT_DIBATALKAN'; readonly eventKey: NamaEventDomain; readonly alasan: string };

export function pastikanTuntas(sisa: never): never {
  throw new Error(`Event tidak tertangani: ${JSON.stringify(sisa)}`);
}

export function assertNominalPositif(nilai: unknown): asserts nilai is number {
  if (typeof nilai !== 'number' || !Number.isFinite(nilai) || nilai <= 0) {
    throw new RangeError(`Nominal sen wajib angka positif, terima: ${String(nilai)}`);
  }
}

export function adalahEventBooking(x: unknown): x is EventPlatform {
  if (typeof x !== 'object' || x === null) {
    return false;
  }
  const obj = x as Record<string, unknown>;
  return (
    (obj['tipe'] === 'SLOT_DIPESAN' || obj['tipe'] === 'SLOT_DIBATALKAN') &&
    typeof obj['eventKey'] === 'string'
  );
}

export function formatRingkasanEvent(ev: EventPlatform): string {
  switch (ev.tipe) {
    case 'SLOT_DIPESAN':
      return `PESAN[${ev.eventKey}]=${ev.nilaiSen}sen`;
    case 'SLOT_DIBATALKAN':
      return `BATAL[${ev.eventKey}]:${ev.alasan}`;
    default:
      return pastikanTuntas(ev);
  }
}
```

### Entrypoint CLI utama: `src/cli-pola.ts`

```ts
// File: src/cli-pola.ts
import {
  adalahEventBooking,
  assertNominalPositif,
  formatRingkasanEvent,
  KONFIG_TENANT,
  type EventPlatform,
  type NamaEventDomain,
} from './pola-modern.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Pattern Matching & TS 7 ===');

// 1. satisfies mempertahankan tipe literal spesifik ('WA' bukan 'WA' | 'EMAIL', 6 bukan number)
const jalurMelati: 'WA' = KONFIG_TENANT['salon-melati-rekaan'].jalurNotif;
const slotMelati: 6 = KONFIG_TENANT['salon-melati-rekaan'].maksSlotPerJam;
console.log(`SatisfiesLiteral: jalur=${jalurMelati} | maksSlot=${slotMelati}`);

// 2. Assertion function menyempitkan 'unknown' menjadi 'number' untuk baris berikutnya
const masukanMentah: unknown = 175_000;
assertNominalPositif(masukanMentah);
const kelipatan: number = masukanMentah + 25_000; // compiler tahu masukanMentah sudah number!

// 3. Template literal type + type guard 'is' + switch exhaustive 'never'
const kunciEvent: NamaEventDomain = 'salon-melati-rekaan:BOOKING_BARU';
const payloadLuar: unknown = {
  tipe: 'SLOT_DIPESAN',
  eventKey: kunciEvent,
  nilaiSen: kelipatan,
} satisfies EventPlatform;

if (adalahEventBooking(payloadLuar)) {
  console.log(`UnionExhaustive=${formatRingkasanEvent(payloadLuar)}`);
}
```

### Pengujian unit otomatis: `test/pola-modern.test.ts`

```ts
// File: test/pola-modern.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adalahEventBooking,
  assertNominalPositif,
  formatRingkasanEvent,
  KONFIG_TENANT,
  type EventPlatform,
} from '../src/pola-modern.ts';

describe('pola-modern Modul 12', () => {
  it('assertNominalPositif melempar RangeError bila bukan angka positif', () => {
    const valid: unknown = 50_000;
    assertNominalPositif(valid);
    assert.equal(valid + 10_000, 60_000);

    assert.throws(() => assertNominalPositif(-5), RangeError);
    assert.throws(() => assertNominalPositif('50000'), RangeError);
  });

  it('satisfies menjaga nilai literal dan discriminated union + type guard aman', () => {
    const notif: 'EMAIL' = KONFIG_TENANT['studio-senja-rekaan'].jalurNotif;
    assert.equal(notif, 'EMAIL');

    const batal: unknown = {
      tipe: 'SLOT_DIBATALKAN',
      eventKey: 'studio-senja-rekaan:BOOKING_BATAL',
      alasan: 'Reschedule',
    } satisfies EventPlatform;
    assert.equal(adalahEventBooking(batal), true);
    if (adalahEventBooking(batal)) {
      assert.equal(
        formatRingkasanEvent(batal),
        'BATAL[studio-senja-rekaan:BOOKING_BATAL]:Reschedule',
      );
    }
  });
});
```

### Demo TC39 Stage 3 Decorator (kompilasi via `tsconfig.decorators.json`): `src-decorators/decorator-tc39.ts`

```ts
// File: src-decorators/decorator-tc39.ts
// Standar Decorator ECMAScript (TC39 Stage 3) di TypeScript 5+/7 tanpa experimentalDecorators
function tandaiRuteLayanan<T extends new (...args: any[]) => object>(
  target: T,
  context: ClassDecoratorContext<T>,
) {
  const namaKelas = String(context.name);
  return class extends target {
    readonly ruteTerdaftar = `/api/${namaKelas.toLowerCase()}`;
  };
}

@tandaiRuteLayanan
class BookingControllerSimulasi {
  readonly layanan = 'salon-melati-rekaan';
}

const instance = new BookingControllerSimulasi() as BookingControllerSimulasi & {
  readonly ruteTerdaftar: string;
};
console.log(`TC39Decorator: kelas=${instance.layanan} | rute=${instance.ruteTerdaftar}`);
```

Jalankan kedua mode eksekusi via `pwsh -NoProfile -File .\kode\uji.ps1`. Output standar CLI utama `node ./src/cli-pola.ts`:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Pattern Matching & TS 7 ===
SatisfiesLiteral: jalur=WA | maksSlot=6
UnionExhaustive=PESAN[salon-melati-rekaan:BOOKING_BARU]=200000sen
```

Dan output demo decorator setelah dikompilasi `tsc -p tsconfig.decorators.json`:

```text
TC39Decorator: kelas=salon-melati-rekaan | rute=/api/bookingcontrollersimulasi
```

Perhatikan baris `SatisfiesLiteral`: compiler mengizinkan variabel bertipe literal ketat `const jalurMelati: 'WA'` dan `const slotMelati: 6` diinisialisasi langsung dari `KONFIG_TENANT['salon-melati-rekaan']`, membuktikan `satisfies` benar-benar menjaga presisi tipe sambil tetap menjamin struktur `Record<TenantKode, KonfigTenant>`. Sementara itu, pada contoh TC39 decorator, perhatikan signature mixin `T extends new (...args: any[]) => object`: TypeScript mewajibkan constructor mixin di level constraint menerima `...args: any[]` agar subclass anonim `class extends target` kompilasi bersih tanpa error `TS2545`.

Cermati pula alur pengamanan tipe berlapis pada `src/cli-pola.ts`: mula-mula `masukanMentah` masuk sebagai `unknown` sehingga operator `+` dilarang compiler. Tepat sesudah `assertNominalPositif(masukanMentah)` dipanggil, compiler mengetahui variabel itu telah terverifikasi secara runtime bernilai `number` positif (> 0) sehingga operasi aritmatika `masukanMentah + 25_000` diizinkan tanpa casting satu kali pun. Selanjutnya `payloadLuar` diteruskan melewati type guard `adalahEventBooking` sebelum memasuki `switch` exhaustive `formatRingkasanEvent`.

---

## Konvensi & best practice production

1. **Pasangkan `as const satisfies TipeKontrak` pada seluruh tabel konfigurasi statis dan mapping permission/role** agar baik kesalahan struktur maupun kehilangan tipe literal sempit sama-sama dicegah saat kompilasi.
2. **Gunakan assertion function (`asserts x is T`) untuk validasi invariant kritis di awal method domain**, dan pakai type guard (`x is T`) saat memfilter koleksi atau mengevaluasi cabang bersyarat non-fatal.
3. **Modelkan nama event message broker, permission string (`${Modul}:${Aksi}`), maupun prefix cache Redis memakai template literal types** agar typo huruf atau pemisah titik dua langsung gagal dikompilasi di seluruh pemanggil.
4. **Sertakan penutup `default: return pastikanTuntas(nilai)` berbasis `never`** di setiap `switch` atas discriminated union agar penambahan jenis event baru tidak pernah terlupakan diam-diam.
5. **Pisahkan konfigurasi kompilasi proyek NestJS ber-decorator dari skrip utilitas Node.js 26 erasable murni** agar masing-masing memakai aturan tsconfig yang tepat guna.
6. **Jaga sinkronisasi antara skema validasi runtime (seperti Zod / Standard Schema di NestJS) dengan tipe statis discriminated union.** Ketika menerima request HTTP dari klien luar, jangan menulis type guard manual berbelit-belit hingga puluhan field; delegasikan validasi payload DTO ke validator schema teruji sehingga logika bisnis di belakangnya selalu menerima objek tervalidasi murni.
7. **Batasi mutasi objek di dalam type guard maupun assertion function**: kedua helper ini hanya boleh membaca serta memverifikasi struktur data, bukan mengonversi atau mengubah nilai properti di tempat. Bila data perlu dinormalisasi (seperti `.trim().toUpperCase()`), kembalikan objek baru melalui fungsi pemetaan terpisah setelah narrowing berhasil.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai anotasi tipe `: Record<string, ...>` ketimbang `satisfies` pada kamus konfigurasi

```ts
// Pseudo-code (salah — menghilangkan tipe literal kunci maupun nilainya!)
const KONFIG: Record<TenantKode, KonfigTenant> = {
  'salon-melati-rekaan': { aktif: true, maksSlotPerJam: 6, jalurNotif: 'WA' },
  'studio-senja-rekaan': { aktif: true, maksSlotPerJam: 3, jalurNotif: 'EMAIL' },
};
// Error tidak langsung terlihat saat membaca properti, namun 'jalurNotif' melebar jadi 'WA' | 'EMAIL'
```

Dengan menggantinya menjadi `as const satisfies Record<TenantKode, KonfigTenant>`, seluruh ketepatan tipe literal terjaga hingga titik penggunaan.

### 2. Menulis assertion function menggunakan arrow function tanpa anotasi tipe eksplisit

Pada TypeScript 5+ hingga TypeScript 7, menulis `const assertAngka = (x: unknown): asserts x is number => { ... }` sering ditolak compiler dengan pesan kesalahan "Assertions require every name in the call target to be declared with an explicit type annotation" (TS2775). Selalu deklarasikan assertion function menggunakan statement `export function assertAngka(x: unknown): asserts x is number`.

### 3. Menggabungkan template literal kartesian yang terlalu besar secara tak terkendali

Template literal types sangat ampuh untuk belasan hingga puluhan kombinasi (misalnya 3 tenant x 4 aksi = 12 union member). Hindari menggabungkan empat union masing-masing 50 literal (`50^4` = 6 juta kombinasi tipe!), karena akan langsung menghabiskan batas union compiler `TS2590` ("Expression produces a union type that is too complex to represent") dan memperlambat language server editor secara drastis.

### 4. Mengira Node.js 26 menjalankan file `.ts` ber-decorator NestJS secara langsung

Menjalankan `node src/app.controller.ts` langsung tanpa build pada file yang memakai `@Controller()` akan langsung gagal `SyntaxError` di V8, karena sintaks decorator memerlukan langkah kompilasi transformasi terlebih dahulu ke JavaScript standar via `tsc` atau SWC (`nest build`).

### 5. Lupa bahwa mutasi ulang variabel setelah pemanggilan `await` membatalkan hasil narrowing lama

Ketika fungsi `async` melakukan penyempitan `assertNominalPositif(nilai)` atau `if (adalahEventBooking(ev))` lalu melewati jeda `await kirimNotifAsync()`, TypeScript tetap mempertahankan narrowing untuk variabel `const` karena referensinya tidak dapat ditugasi ulang. Namun bila variabel tersebut dideklarasikan dengan `let` atau diakses lewat properti objek luar yang berpotensi dimodifikasi di tengah jeda asinkron, simpan nilai hasil narrowing ke variabel `const` lokal sebelum memanggil `await` agar kestabilan tipe terjaga sepanjang fungsi.

---

## Di dunia nyata

Dalam ekosistem **NestJS 11** untuk **salon-melati-rekaan & studio-senja-rekaan**, konsep-konsep modul ini membentuk kontrak statis aplikasi backend:

1. **Event-Driven Internal & Webhook Routing (`NamaEventDomain` + `never`)**: Event domain internal yang dikirim melalui `EventEmitter2` maupun antrean BullMQ diberi tipe ketat `` `${TenantKode}:${AksiBooking}` ``. Listener serta webhook router memecah union `EventPlatform` melalui `switch` berpenutup `never`, memastikan tidak ada event terlewat setiap kali fitur baru diluncurkan.
2. **Metadata & Dependency Injection Berbasis Decorator di NestJS**: Setiap modul controller (`@Controller('booking')`), penyedia layanan (`@Injectable()`), dan dekorator otorisasi kustom (`@TenantAccess('melati')`) di codebase NestJS memanfaatkan `experimentalDecorators: true` beserta `emitDecoratorMetadata: true` yang dikompilasi ke `./dist` saat build produksi. Pada waktu bersamaan, tim menjaga modul kalkulasi domain murni bebas decorator agar tetap bisa diuji cepat langsung oleh Node.js 26 `node --test`.
3. **Konfigurasi Multi-Tenant Statis Memakai `satisfies`**: Daftar batas kuota harian dan jalur notifikasi standar per tenant diverifikasi saat build memakai `as const satisfies Record<TenantKode, KonfigTenant>`, memberikan intellisense tepat sampai angka literal dan menolak kesalahan ketik kunci sejak di editor developer.

```
Payload / Event Masuk (unknown)
  └─► Type Guard ('is') & Assertion Function ('asserts')
        └─► Template Literal Event Key + KONFIG_TENANT (satisfies)
              └─► Discriminated Union Switch + Helper Exhaustiveness ('never')
                    └─► Terintegrasi dengan Boundary Controller (@Controller NestJS)
```

Pemisahan tegas antara fitur sistem tipe statis yang lenyap saat eksekusi (`satisfies`, template literal types, assertion function, `never`) dengan fitur pembangun runtime berbasis metadata (`@decorator`) memberi tim backend **salon-melati-rekaan & studio-senja-rekaan** kecepatan iterasi tinggi di Node.js 26 sekaligus kesiapan penuh saat dirangkai menjadi modul produksi NestJS 11.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini lalu uji seluruhnya otomatis melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Assertion Function & Exhaustive `never` (`assertion-dan-union.ts`)**: Implementasikan `assertTeksTidakKosong(val: unknown): asserts val is string` yang melempar `TypeError` jika masukan bukan string non-kosong, serta `renderAksi(aksi: AksiPesan)` yang menangani seluruh union lewat `switch` dan `never`.
   *Kriteria selesai:* Setelah `assertTeksTidakKosong(raw)` lolos, pemanggil dapat langsung memanggil `raw.toUpperCase()` tanpa cast, sementara string spasi `"   "` melempar `TypeError` di `node --test`. Pembanding: [Latihan 1](./solusi/latihan-1/assertion-dan-union.ts) dan [test latihan 1](./solusi/latihan-1/assertion-dan-union.test.ts).

2. **Latihan 2 · `satisfies` & Template Literal Rute API (`satisfies-template-literal.ts`)**: Buat template literal `RuteApi = \`/api/${Tenant}/${ModulRute}\`` serta kamus `RUTE_TERDAFTAR` yang memadukan `as const satisfies Record<string, RuteApi>`.
   *Kriteria selesai:* Variabel `const r1: '/api/melati/booking' = RUTE_TERDAFTAR.bookingMelati;` terkompilasi tanpa widening ke string umum dan lolos `node --test`. Pembanding: [Latihan 2](./solusi/latihan-2/src/satisfies-template-literal.ts) dan [test latihan 2](./solusi/latihan-2/test/satisfies-template-literal.test.ts).

3. **Latihan 3 · TC39 Standard Class Decorator (`decorator-tc39-latihan.ts`)**: Buat decorator kelas TC39 `@labelVersi` (`ClassDecoratorContext`) pada proyek `solusi/latihan-3` dengan `"erasableSyntaxOnly": false`, lalu kompilasi memakai `tsc` ke `dist/` dan jalankan dengan `node`.
   *Kriteria selesai:* Eksekusi `node ./solusi/latihan-3/dist/decorator-tc39-latihan.js` mencetak tepat `DECORATOR_OK=KatalogMelati:v2`. Pembanding: [Latihan 3](./solusi/latihan-3/src/decorator-tc39-latihan.ts).

4. **Latihan 4 · Aplikasi CLI Event Router Template Literal (`event-router-cli.ts`)**: Implementasikan `ruteEvent(ev)` memakai template literal type `${Tenant}:BOOKING_BARU | ${Tenant}:BATAL`, mengembalikan target antrean pada argumen valid (`exit 0`), atau menulis error ke stderr dengan `exit 2` untuk event asing.
   *Kriteria selesai:* Masukan `'melati:BOOKING_BARU'` mencetak `ROUTE_OK=ANTRIAN_MELATI_MASUK` (exit `0`), dan `'ASING:X'` keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/event-router-cli.ts) dan [test latihan 4](./solusi/latihan-4/test/event-router-cli.test.ts).

---

## Ringkasan

- Padukan [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union) dengan helper [never](../../../05-lampiran/glosarium.md#never) untuk mendapatkan exhaustiveness checking seketat pattern matching di compile time TypeScript.
- Amankan batas data `unknown` memakai [type guard](../../../05-lampiran/glosarium.md#type-guard) (`is`) untuk percabangan kondisional maupun [assertion function](../../../05-lampiran/glosarium.md#assertion-function) (`asserts`) untuk invariant yang gagal cepat.
- Gunakan operator [satisfies](../../../05-lampiran/glosarium.md#satisfies) untuk validasi konfigurasi tanpa mengorbankan tipe literal spesifik, serta [template literal type](../../../05-lampiran/glosarium.md#template-literal-type) untuk membentuk kontrak nama event dan rute bebas typo.
- Pahami perbedaan **experimental decorators** (syarat metadata refleksi NestJS) melawan **TC39 Stage 3 decorators**, serta ingat bahwa kode ber-decorator memerlukan langkah kompilasi `tsc`/SWC sebelum dijalankan di Node.js 26.
- Jaga pula konsistensi narrowing dengan menyimpan nilai hasil pemeriksaan ke variabel `const` lokal bila pemrosesan berlanjut melewati batas pemanggilan `await`, serta hindari kombinasi template literal kartesian yang terlalu besar agar waktu kompilasi `tsgo` tetap instan di monorepo NestJS.

---

## Referensi resmi

- [TypeScript Handbook — Narrowing, Type Predicates & Assertion Functions](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)
- [TypeScript Release Notes — The `satisfies` Operator](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator)
- [TypeScript Handbook — Template Literal Types](https://www.typescriptlang.org/docs/handbook/2/template-literal-types.html)
- [TypeScript Release Notes — Standard ECMAScript Decorators vs `experimentalDecorators`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#decorators)
- [Node.js Documentation — TypeScript Support & Type Stripping](https://nodejs.org/api/typescript.html)

---

← [11 · Functional programming & immutability](../11-functional-programming-dan-immutability/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) →
