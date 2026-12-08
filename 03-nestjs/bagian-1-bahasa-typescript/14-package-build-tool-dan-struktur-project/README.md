<!-- status:draft -->

# Modul 14 · Package, build tool & struktur project

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami anatomi berkas [package.json](../../../05-lampiran/glosarium.md#package-json), menjalankan otomasi `scripts`, membaca aturan [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning) (`^`, `~`, exact), serta mengunci versi dependensi turunan memakai [lockfile](../../../05-lampiran/glosarium.md#lockfile) (`pnpm-lock.yaml`).
2. Membandingkan mekanisme instalasi flat `npm` melawan content-addressable store milik [pnpm](../../../05-lampiran/glosarium.md#pnpm) dalam mencegah [phantom dependency](../../../05-lampiran/glosarium.md#phantom-dependency).
3. Membedakan sistem modul [ESM](../../../05-lampiran/glosarium.md#esm) (`import`/`export`, `"type": "module"`, `"exports"`) versus [CommonJS](../../../05-lampiran/glosarium.md#commonjs) (`require`/`module.exports`) sekaligus menjembatani modul `.cjs` lama memakai `createRequire`.
4. Mengonfigurasi pewarisan [tsconfig.json](../../../05-lampiran/glosarium.md#tsconfig) (`tsconfig.base.json` & `tsconfig.build.json`) pada Node.js 26 + TypeScript 7 (`tsgo`): `target`, `module: "nodenext"`, `strict`, `erasableSyntaxOnly`, dan `verbatimModuleSyntax`.
5. Mengamankan konsistensi gaya serta kualitas kode memakai [linter](../../../05-lampiran/glosarium.md#linter) dan formatter (**Biome** serta pola **ESLint + Prettier**), sekaligus menyusun struktur multi-paket berbasis `pnpm workspace`.

---

## Konsep

Ketika proyek **salon-melati-rekaan** dan **studio-senja-rekaan** baru berwujud tiga file TypeScript eksperimental, satu file `tsconfig.json` tunggal sudah memadai. Namun di sistem backend sesungguhnya—saat logika tarif & validasi domain perlu dipakai bersama oleh API HTTP NestJS, worker notifikasi WhatsApp latar belakang, serta skrip CLI operasional—menjaga satu folder `src/` raksasa cepat berubah menjadi kusut: tidak jelas library mana yang boleh meng-import berkas internal mana, konfigurasi Node modern (ESM) berbenturan dengan package npm lama (CommonJS), dan tanpa lockfile serta linter otomatis, kode yang jalan mulus di laptop seorang pengembang bisa mendadak gagal saat di-deploy ke server.

Di ekosistem **Node.js 26 + TypeScript 7 (`tsgo`)**, seluruh tata kelola tersebut berpusat pada lima pilar: manifest **`package.json`**, package manager ketat **pnpm** beserta **`pnpm-workspace.yaml`**, pemisahan modul **ESM vs CommonJS**, pewarisan **`tsconfig.base.json`**, serta pengaman kualitas statis **Biome / ESLint + Prettier**.

```
Arsitektur pnpm Workspace & Build TypeScript 7 (salon-melati-rekaan & studio-senja-rekaan)
kode/
   ├── package.json             (root monorepo, packageManager: pnpm@10.15.0, script orchestrator)
   ├── pnpm-workspace.yaml      (deklarasi packages/* -> link antar-paket internal via workspace:*)
   ├── pnpm-lock.yaml           (kunci hash & versi persis seluruh dependency tree — wajib commit)
   ├── tsconfig.base.json       (strict, nodenext, erasableSyntaxOnly, verbatimModuleSyntax)
   ├── biome.json               (linter + formatter cepat native siap TypeScript 7.0)
   └── packages/
       ├── domain/              (@rekaan/domain — ESM exports dist/*.js & dist/*.d.ts)
       └── app/                 (@rekaan/app — consumes @rekaan/domain + legacy-pajak.cjs)
```

### 1. `package.json`, `scripts`, SemVer, dan `pnpm-lock.yaml`

Berkas **[package.json](../../../05-lampiran/glosarium.md#package-json)** berfungsi sebagai kartu identitas sekaligus panel kendali proyek Node.js dan TypeScript:
- **Metadata & titik masuk**: `name`, `version`, `"private": true` (mencegah repositori aplikasi internal tak sengaja di-publish ke registry publik npm!), `"type": "module"` (mengaktifkan ESM secara default untuk semua berkas `.js` dan `.ts`), serta field **`"exports"`** (mendefinisikan persis jalur publik mana yang boleh di-import pihak luar, sekaligus melindungi file internal agar tidak langsung di-deep-import).
- **`"packageManager"`**: misalnya `"pnpm@10.15.0"`, mendokumentasikan versi persis package manager tim.
- **`"dependencies"` vs `"devDependencies"`**: library yang benar-benar dibutuhkan ketika aplikasi berjalan di container produksi masuk ke `dependencies`, sedangkan perkakas pengembangan seperti `typescript`, `@types/node`, test runner, serta `@biomejs/biome` diletakkan di `devDependencies` sehingga dapat dilewati di build produksi via `pnpm install --prod`.
- **`"scripts"`**: alias terminal portabel lintas OS (`"typecheck"`, `"build"`, `"test"`, `"lint"`, `"format:check"`, `"start"`), di mana pnpm otomatis menambahkan `node_modules/.bin` ke `PATH` eksekusi script tanpa mengharuskan developer meng-install tool CLI secara global.

Pahami makna rentang **[semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning)** (`MAJOR.MINOR.PATCH`) saat mendeklarasikan versi package di `package.json`:

| Sintaks Versi | Arti Pembaruan Saat Resolusi Baru | Contoh Rentang yang Diizinkan | Kapan Dipakai |
| :--- | :--- | :--- | :--- |
| **`^7.0.2`** (Caret — default) | Boleh naik ke versi **`MINOR`** atau **`PATCH`** lebih baru dalam `MAJOR` yang sama | `>=7.0.2 <8.0.0` | Dependensi stabil SemVer umum |
| **`~3.10.2`** (Tilde) | Hanya mengizinkan kenaikan **`PATCH`** (bugfix) di dalam `MINOR` yang sama | `>=3.10.2 <3.11.0` | Library sensitif perubahan perilaku minor |
| **`26.6.11`** (Exact Pinning) | Hanya boleh memakai tepat versi persis tersebut tanpa variasi | `=26.6.11` | Tool krusial atau paket dengan riwayat regresi |
| **`workspace:*`** | Menautkan langsung ke paket saudaranya di dalam `pnpm workspace` | Folder lokal `packages/*` | Monorepo modul internal perusahaan |

Ingat aturan emas produksi: **`package.json` hanya menyatakan kehendak rentang versi (`^7.0.2`), sedangkan [`pnpm-lock.yaml`](../../../05-lampiran/glosarium.md#lockfile) mencatat versi persis beserta checksum SHA-512 setiap paket induk dan paket transitif!** Jangan pernah menghapus ataupun mengabaikan `pnpm-lock.yaml` dari Git; di server CI/CD selalu jalankan **`pnpm install --frozen-lockfile`** supaya build menolak berjalan jika ada ketidaksinkronan antara `package.json` dan `pnpm-lock.yaml`.

### 2. Mengapa pnpm, Bukan npm Standar?

Di `npm` klasik, resolver memakai struktur **`node_modules` datar (hoisted)**: seluruh dependensi tingkat pertama maupun ratusan dependensi transitif disalin mendatar ke `node_modules/` proyek Anda, berulang-ulang di setiap repositori di disk. Struktur datar ini memicu celah terkenal bernama **[phantom dependency](../../../05-lampiran/glosarium.md#phantom-dependency)**—kode aplikasi Anda bisa meng-import library seperti `lodash` atau `ms` padahal nama paket itu tidak pernah tercantum di `package.json` Anda (kebetulan saja numpang ada karena dipakai library lain!). Begitu library induk menghapus `ms` di rilis patch berikutnya, aplikasi produksi Anda tiba-tiba error saat runtime.

Sebaliknya, **[pnpm](../../../05-lampiran/glosarium.md#pnpm)** bekerja jauh lebih cepat dan higienis melalui dua mekanisme:
1. **Content-Addressable Global Store**: satu file paket disimpan tepat satu kali di store global di disk komputer Anda, lalu ditautkan ke proyek lewat **hardlink** (menghemat gigabyte ruang SSD saat mengerjakan puluhan proyek sekaligus).
2. **Symlink `node_modules` Terisolasi**: di root `node_modules/`, hanya dependensi yang **secara eksplisit Anda tulis di `package.json`** yang dapat dilihat oleh resolver modul Node.js. Upaya meng-import paket yang tidak tercantum di `package.json` langsung gagal saat compile maupun testing—menutup phantom dependency sepenuhnya!

Dalam lingkungan monorepo dengan `pnpm-workspace.yaml`, pnpm menciptakan symlink langsung dari `packages/app/node_modules/@rekaan/domain` ke `packages/domain`. Akibatnya, baik compiler `tsc` maupun runtime Node.js 26 menyelesaikan `import ... from '@rekaan/domain'` melalui standar conditional `"exports"` milik paket domain: ketika Anda menulis kode dan menjalankan `tsc --noEmit`, TypeScript membaca kondisi `"types": "./dist/tarif.d.ts"` untuk memperoleh tanda tangan tipe ketat; sedangkan ketika Node.js 26 mengeksekusi program di runtime (baik lewat `node src/cli-workspace.ts` maupun `node dist/cli-workspace.js`), resolver Node.js mengabaikan kunci `"types"` dan langsung memuat target `"default": "./dist/tarif.js"`. Pola pemisahan kontrak ekspor inilah yang membuat paket workspace bekerja mulus dan terenkapsulasi di seluruh tahap development, test, serta container produksi.

### 3. ESM vs CommonJS: Aturan Modern di Node.js 26 + NestJS

JavaScript memiliki dua format modul berbeda di sepanjang sejarahnya:
- **[ESM](../../../05-lampiran/glosarium.md#esm) (ECMAScript Modules)**: standar resmi bahasa memakai sintaks statis **`import ... from '...'`** dan **`export`**, mendukung top-level `await`, analisis tree-shaking optimal oleh bundler, serta menjadi format default repositori baru ketika `"type": "module"` aktif di `package.json` (atau ekstensi file `.mts`/`.mjs`). Di mode ESM Node.js, **ekstensi file atau path eksplisit wajib tertulis** pada import relatif maupun dipetakan via field `"exports"` di `package.json` (seperti `'@rekaan/domain'`).
- **[CommonJS](../../../05-lampiran/glosarium.md#commonjs) (CJS)**: sistem lawas Node.js memakai fungsi sinkron **`require(...)`** dan **`module.exports`**. File dengan ekstensi **`.cjs`** (atau `.js` di proyek tanpa `"type": "module"`) diperlakukan sebagai CommonJS.

Apa yang harus dilakukan jika proyek ESM modern Anda masih harus memanggil utilitas atau konfigurasi lama berformat CommonJS (`legacy-pajak.cjs`)? Node.js menyediakan jembatan standar bawaan tanpa dependensi luar: **`import { createRequire } from 'node:module';`**, lalu buat `const require = createRequire(import.meta.url);` dan muat modul `.cjs` tersebut secara type-safe dengan anotasi interface TypeScript!

### 4. Memahami Setelan Inti `tsconfig.json` dan Pewarisan `tsconfig.base.json`

Di dalam monorepo dengan beberapa package (`@rekaan/domain`, `@rekaan/app`), menduplikasi seluruh opsi compiler di setiap sub-paket mengundang perbedaan aturan antar-tim. Seperti fungsi `Directory.Build.props` di .NET, ekosistem TypeScript mewariskan aturan standar melalui berkas **`tsconfig.base.json`** menggunakan properti **`"extends": "../../tsconfig.base.json"`**.

Perhatikan alasan di balik opsi krusial pada `tsconfig.base.json` kita di era **Node.js 26 + TypeScript 7 (`tsgo`)**:

| Opsi `compilerOptions` | Nilai Direkomendasikan | Alasan Teknis & Pengaruh Nyata |
| :--- | :--- | :--- |
| **`target` & `lib`** | `"esnext"` | Menghasilkan kode ECMAScript paling mutakhir yang didukung penuh mesin V8 Node.js 26 |
| **`module` & `moduleResolution`** | `"nodenext"` | Memaksa TypeScript mengikuti aturan resolusi ESM & `"exports"` Node.js yang sesungguhnya (anti error runtime saat deploy) |
| **`strict`** | `true` | Mengaktifkan `strictNullChecks`, `noImplicitAny`, serta pemeriksaan fungsi ketat secara penuh |
| **`allowImportingTsExtensions`** | `true` (saat `noEmit: true`) | Mengizinkan `import ... from './tarif.ts'` untuk native type stripping Node 26 saat pengembangan/unit test |
| **`erasableSyntaxOnly`** | `true` | Menolak sintaks non-erasable (`enum`, `namespace` kode, parameter properties constructor) agar file `.ts` bisa dieksekusi langsung oleh Node.js 26 tanpa kompilasi |
| **`verbatimModuleSyntax`** | `true` | Memastikan import bertipe semata memakai `import { type PaketLayanan }` sehingga aman dihapus sempurna ketika runtime type stripping |

Perhatikan pasangan **`tsconfig.json`** (dengan `"noEmit": true`, `"allowImportingTsExtensions": true` untuk pemeriksaan cepat IDE & `tsc --noEmit` bersama file test `.ts`) dengan **`tsconfig.build.json`** (yang menurunkan `"noEmit": false`, `"allowImportingTsExtensions": false`, `"declaration": true`, `"outDir": "./dist"` guna menghasilkan `.js` + `.d.ts` siap pakai antar-paket workspace maupun rilis produksi)!

### 5. Linting, Formatting, dan Struktur Folder (`pnpm workspace`)

Menjaga konsistensi sintaks dan mencegah bug halus (variabel menganggur, perbandingan `==` lemah, `any` implisit, import tidak terpakai) membutuhkan dua lapisan penjagaan statis di luar `tsc`:
1. **Linter** (analisis kualitas kode & potensi bug) dan **Formatter** (merapikan indentasi, tanda kutip, spasi, baris panjang secara deterministik).
   Secara tradisional, proyek Node.js/NestJS menggunakan pasangan **ESLint (flat config `eslint.config.mjs`)** + **Prettier (`.prettierrc`)**. Di sisi lain, generasi perkakas baru berbasis Rust/Go menghadirkan **Biome (`biome.json`)**, satu binary tunggal super-cepat yang menjalankan fungsi lint sekaligus format dalam hitungan milidetik.
2. **Kompatibilitas nyata era TypeScript 7.0 (`tsgo`)**: ketika berpindah ke **TypeScript 7.0** (compiler native baru Go), penting mengetahui bahwa ekosistem **`typescript-eslint` (`8.x`)** memiliki peer constraint compiler `typescript >=4.8.4 <6.1.0` dan langsung berhenti dengan pesan error saat dijalankan memakai `typescript 7.0.x` (kecuali dipasang side-by-side bersama paket TS 6.0 hingga `typescript-eslint` merilis dukungan API TS 7.1+). Oleh sebab itu, proyek modern di modul ini memanfaatkan **`@biomejs/biome`** (`biome.json`) sebagai linter sekaligus formatter cepat bebas konflik dengan TypeScript 7.0, sementara pada proyek NestJS yang mengandalkan plugin ESLint khusus Anda tetap dapat memakai **ESLint + Prettier** bersama TypeScript 6.x atau jalur transisi resminya.
3. **Konfigurasi praktis yang umum dijumpai di tim NestJS**: pada proyek berbasis ESLint + Prettier klasik, Anda biasanya menemukan `.prettierrc` (mengatur `"singleQuote": true`, `"semi": true`, `"tabWidth": 2`) dan flat config `eslint.config.mjs` plus plugin `eslint-config-prettier` guna mencegah aturan format ESLint bertabrakan dengan Prettier. Di sisi lain, pada konfigurasi `biome.json` terpadu, kedua tahap tersebut langsung berjalan sekaligus melalui satu perintah `biome check --write` (saat perbaikan lokal) maupun `biome check` (mode read-only di CI agar gagal jika ada file yang belum ter-format atau masih melanggar aturan lint).

> [!IMPORTANT]
> **Di production:** Jangan pernah menggabungkan perintah `build` atau menjalankan kode sebelum melewati empat gerbang CI wajib: `pnpm install --frozen-lockfile`, pengecekan tipe (`tsc`), `biome check` / ESLint+Prettier, serta `test`. Pastikan pula folder `packages/` memisahkan modul inti domain murni (`@rekaan/domain`) dari lapisan aplikasi (`@rekaan/app`) menggunakan deklarasi `"exports"` eksplisit di `package.json` supaya kode konsumsi luar tidak merambat masuk ke file internal!

> [!WARNING]
> **Jebakan:** Jangan pernah meng-commit direktori `node_modules/` ataupun hasil kompilasi `dist/` ke Git, tetapi **wajib** meng-commit `pnpm-lock.yaml` dan `pnpm-workspace.yaml`! Kesalahan umum lainnya adalah menyetel `"moduleResolution": "bundler"` pada library atau aplikasi backend Node.js yang sebenarnya dijalankan langsung oleh runtime Node. Mode `"bundler"` mengizinkan import tanpa ekstensi yang langsung meledak dengan `ERR_MODULE_NOT_FOUND` begitu dijalankan oleh Node.js di container produksi—gunakan selalu `"nodenext"` untuk aplikasi server backend.

> [!NOTE]
> **Yang baru di versi berikutnya:** Kolaborasi **Node.js 26 + TypeScript 7 (`tsgo`) + pnpm 10 + Biome 2** membawa lompatan produktivitas drastis: compiler Go TypeScript 7 memangkas waktu `tsc` hingga hitungan sub-detik, Node.js 26 menjalankan skrip `.ts` dan `node --test` langsung tanpa step kompilasi perantara, dan Biome 2 memeriksa linting + formatting seluruh workspace dalam beberapa milidetik tanpa perlu puluhan plugin yang saling beradu versi peer dependency.

---

## Praktik

Pada latihan utama ini kita membangun monorepo `pnpm workspace` nyata milik **salon-melati-rekaan & studio-senja-rekaan** di folder `03-nestjs/bagian-1-bahasa-typescript/14-package-build-tool-dan-struktur-project/kode/` yang terdiri atas dua paket terhubung (`@rekaan/domain` dan `@rekaan/app`), konfigurasi `tsconfig.base.json`, integrasi CommonJS `.cjs` di dalam ESM, serta verifikasi penuh menggunakan TypeScript 7 (`tsc`) dan `@biomejs/biome`.

Deklarasi workspace root `kode/pnpm-workspace.yaml`:

```yaml
packages:
  - "packages/*"
```

Manifest root `kode/package.json` yang mengatur workflow lintas workspace:

```json
{
  "name": "belajar-modul-14-workspace",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "pnpm --filter @rekaan/domain build && pnpm --filter @rekaan/app build",
    "typecheck": "pnpm --filter @rekaan/domain build && pnpm -r typecheck",
    "test": "pnpm --filter @rekaan/domain build && pnpm -r test",
    "lint": "biome lint packages",
    "format:check": "biome format packages",
    "check": "biome check packages",
    "start": "pnpm --filter @rekaan/domain build && node ./packages/app/src/cli-workspace.ts"
  },
  "devDependencies": {
    "@biomejs/biome": "^2.4.0",
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi bersama `kode/tsconfig.base.json` dan aturan linter/formatter `kode/biome.json`:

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
  }
}
```

```json
{
  "vcs": {
    "enabled": false
  },
  "files": {
    "includes": ["packages/**/*.ts", "packages/**/*.cjs", "!packages/**/dist"]
  },
  "formatter": {
    "enabled": true,
    "indentStyle": "space",
    "indentWidth": 2
  },
  "javascript": {
    "formatter": {
      "quoteStyle": "single"
    }
  },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true
    }
  }
}
```

### Paket Internal Pertama (`@rekaan/domain`) dengan `"exports"` Terkunci

Perhatikan cara `kode/packages/domain/package.json` dan `kode/packages/domain/tsconfig.build.json` mengekspos kontrak tipe (`types`) sekaligus JavaScript terkompilasi (`default`):

```json
{
  "name": "@rekaan/domain",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/tarif.d.ts",
      "default": "./dist/tarif.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "node --test \"./test/*.test.ts\""
  }
}
```

```ts
// File: packages/domain/src/tarif.ts
export interface PaketLayanan {
  readonly kode: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly tarifSen: number;
}

export function hitungTotalPaketSen(daftar: readonly PaketLayanan[]): number {
  let totalSen = 0;
  for (const item of daftar) {
    if (!Number.isInteger(item.tarifSen) || item.tarifSen < 0) {
      throw new RangeError(`Tarif sen tidak valid untuk ${item.kode}`);
    }
    totalSen += item.tarifSen;
  }
  return totalSen;
}
```

```ts
// File: packages/domain/test/tarif.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hitungTotalPaketSen } from '../src/tarif.ts';

describe('@rekaan/domain tarif', () => {
  it('menjumlahkan tarif dalam minor unit sen', () => {
    const total = hitungTotalPaketSen([
      { kode: 'SMR-CREAM', merek: 'salon-melati-rekaan', tarifSen: 15_000_00 },
      { kode: 'SSR-FOTO', merek: 'studio-senja-rekaan', tarifSen: 35_000_00 },
    ]);
    assert.equal(total, 50_000_00);
  });
});
```

### Paket Konsumen (`@rekaan/app`) Menghubungkan ESM `@rekaan/domain` dan CommonJS `.cjs`

Perhatikan `kode/packages/app/package.json` yang memakai protokol **`"workspace:*"`** agar selalu merujuk versi lokal `@rekaan/domain`:

```json
{
  "name": "@rekaan/app",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "@rekaan/domain": "workspace:*"
  },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "node --test \"./test/*.test.ts\""
  }
}
```

```js
// File: packages/app/src/legacy-pajak.cjs
// Contoh modul CommonJS lama yang tetap bisa dimuat dari proyek ESM via createRequire
module.exports = {
  hitungPajakLayananSen(subtotalSen, tarifPersen) {
    return Math.round((subtotalSen * tarifPersen) / 100);
  },
};
```

```ts
// File: packages/app/src/cli-workspace.ts
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { hitungTotalPaketSen, type PaketLayanan } from '@rekaan/domain';

interface ModulPajakCjs {
  hitungPajakLayananSen(subtotalSen: number, tarifPersen: number): number;
}

const require = createRequire(import.meta.url);
const jalurCjs = import.meta.url.endsWith('.ts')
  ? './legacy-pajak.cjs'
  : '../src/legacy-pajak.cjs';
const modulPajak = require(jalurCjs) as ModulPajakCjs;

export function hitungGrandTotalSen(daftar: readonly PaketLayanan[]): {
  subtotalSen: number;
  pajakSen: number;
  grandTotalSen: number;
} {
  const subtotalSen = hitungTotalPaketSen(daftar);
  const pajakSen = modulPajak.hitungPajakLayananSen(subtotalSen, 11);
  return {
    subtotalSen,
    pajakSen,
    grandTotalSen: subtotalSen + pajakSen,
  };
}

const apakahMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (apakahMain) {
  const ringkasan = hitungGrandTotalSen([
    { kode: 'SMR-POTONG', merek: 'salon-melati-rekaan', tarifSen: 100_000_00 },
    { kode: 'SSR-POTRET', merek: 'studio-senja-rekaan', tarifSen: 200_000_00 },
  ]);
  console.log(
    '=== salon-melati-rekaan & studio-senja-rekaan — pnpm Workspace ===',
  );
  console.log(
    `Workspace ESM+CJS | subtotalSen=${ringkasan.subtotalSen} | pajakSen=${ringkasan.pajakSen} | grandTotalSen=${ringkasan.grandTotalSen}`,
  );
}
```

```ts
// File: packages/app/test/cli-workspace.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hitungGrandTotalSen } from '../src/cli-workspace.ts';

describe('@rekaan/app workspace + CJS interop', () => {
  it('menggabungkan @rekaan/domain ESM dan modul pajak CJS', () => {
    const hasil = hitungGrandTotalSen([
      { kode: 'SMR-SPA', merek: 'salon-melati-rekaan', tarifSen: 100_000_00 },
    ]);
    assert.deepEqual(hasil, {
      subtotalSen: 100_000_00,
      pajakSen: 11_000_00,
      grandTotalSen: 111_000_00,
    });
  });
});
```

Jalankan seluruh verifikasi workspace (`pnpm run build`, `typecheck`, `biome check`, eksekusi native `.ts` & hasil build `dist/*.js`, `node --test`, plus empat latihan) menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`. Output eksekusi `cli-workspace.ts` mencetak persis:

```text
=== salon-melati-rekaan & studio-senja-rekaan — pnpm Workspace ===
Workspace ESM+CJS | subtotalSen=30000000 | pajakSen=3300000 | grandTotalSen=33300000
```

Perhatikan bagaimana **`@rekaan/app`** meng-import `@rekaan/domain` dengan gaya ESM murni yang juga mengikutkan `type PaketLayanan` secara aman untuk `verbatimModuleSyntax`, sekaligus memuat `./legacy-pajak.cjs` dengan `createRequire(import.meta.url)` baik ketika dijalankan langsung dari `.ts` maupun sesudah dikompilasi ke `dist/cli-workspace.js`.

---

## Konvensi & best practice production

1. **Selalu commit `pnpm-lock.yaml` bersama perubahan `package.json`** dan pakai `pnpm install --frozen-lockfile` di setiap pipeline CI/CD maupun Dockerfile produksi.
2. **Aktifkan `"private": true` pada root workspace maupun paket internal aplikasi**, agar perintah tidak sengaja seperti `pnpm publish` tidak pernah membocorkan source code bisnis perusahaan ke npm registry publik.
3. **Pecah konfigurasi TypeScript ke `tsconfig.base.json` (aturan ketat bersama) dan `tsconfig.build.json` (`noEmit: false`, `declaration: true`)**, serta pertahankan `"module": "nodenext"`, `"strict": true`, dan `"verbatimModuleSyntax": true`.
4. **Kunci batas API modul via `"exports"` di `package.json`**: hanya ekspos fungsi atau type publik yang memang menjadi kontrak agar modul konsumen tidak melakukan deep import ke detail internal `dist/...`.
5. **Jalankan linter dan formatter secara otomatis lewat `pre-commit` atau CI (`biome check` / ESLint + Prettier)** sehingga review code tim berfokus pada logika arsitektur dan keamanan, bukan perdebatan spasi maupun tanda kutip.
6. **Pisahkan `dependencies` produksi dari `devDependencies`** serta pahami perbedaan paket yang dijalankan langsung via TypeScript native vs paket terkompilasi agar container image produksi tetap ramping tanpa compiler dev yang tidak perlu.

---

## Kesalahan umum (anti-pattern)

### 1. Memakai `"moduleResolution": "bundler"` di aplikasi backend Node.js

Setelan `"bundler"` memang nyaman bagi proyek frontend Vite/Webpack, tetapi membiarkan import tanpa ekstensi maupun pemetaan subpath yang tidak sah menurut spesifikasi ESM Node.js. Saat hasil `tsc` dijalankan oleh runtime `node ./dist/main.js` di container produksi, proses seketika crash dengan `ERR_MODULE_NOT_FOUND`. Selalu kunci `"module": "nodenext"` + `"moduleResolution": "nodenext"` untuk backend Node.js.

### 2. Mengandalkan `phantom dependency` tanpa mendeklarasikannya di `package.json`

Ketika developer menulis `import yaml from 'js-yaml'` hanya karena paket itu kebetulan terpasang oleh tool lain saat memakai `npm`, build akan mendadak patah saat tool lain itu di-upgrade atau ketika proyek pindah ke pnpm. Setiap paket yang langsung di-import wajib tercatat eksplisit di `dependencies` atau `devDependencies` paket bersangkutan.

### 3. Mengabaikan `pnpm-lock.yaml` di `.gitignore`

Menempatkan lockfile ke `.gitignore` membuat setiap instalasi di server CI maupun mesin pengembang menarik versi minor/patch berbeda dari rentang `^` pada `package.json`, menghancurkan jaminan reproducibility build produksi dan membuka risiko bug kejutan dari paket pihak ketiga.

### 4. Mencampur `module.exports` dengan `"type": "module"` di file `.js` biasa

```js
// Salah ketika package.json memakai "type": "module" di dalam berkas *.js biasa!
module.exports = { pajak: 11 }; // ReferenceError: module is not defined in ES module scope
```

Di proyek `"type": "module"`, seluruh file berekstensi `.js` diparsing sebagai ESM yang tidak mengenal `require` maupun `module.exports`. Gunakan ekstensi eksplisit **`.cjs`** bila masih perlu menyediakan modul CommonJS (lalu muat via `createRequire`), atau konversi sepenuhnya menjadi sintaks `export` ESM.

### 5. Lupa mem-build paket library workspace sebelum menjalankan atau mengecek paket konsumen

Saat paket `@rekaan/domain` mengekspor `"default": "./dist/tarif.js"` dan `"types": "./dist/tarif.d.ts"`, menjalankan `node ./packages/app/src/cli-workspace.ts` sebelum `packages/domain` menghasilkan `dist/` akan memicu `ERR_MODULE_NOT_FOUND` atau `TS2307`. Selalu posisikan skrip orkestrator workspace root (`"pnpm --filter @rekaan/domain build && ..."`) atau eksekusi **`pnpm -r build`** berurutan topologi lewat graf workspace pnpm.

### 6. Memaksa memasang `typescript-eslint` versi lama di proyek TypeScript 7.0 (`tsgo`) tanpa penyesuaian

Seperti yang kita buktikan di ekosistem Node.js 26 + TypeScript 7.0, memasang `typescript-eslint` (`8.x`) terhadap compiler Go TypeScript 7 memicu mismatch peer dependency dan runtime failure (`typescript-eslint does not support TS 7.0`) apabila dijalankan langsung tanpa TypeScript 6.0 side-by-side. Pilih tooling yang kompatibel penuh dengan toolchain target (`@biomejs/biome` untuk proyek TS 7 native, atau pin compiler TypeScript 6.x pada repositori lama yang bergantung kuat pada aturan khusus plugin ESLint).

---

## Di dunia nyata

Dalam arsitektur **NestJS** bersama **Node.js 26** dan **pnpm workspace** untuk mengelola platform **salon-melati-rekaan** dan **studio-senja-rekaan**, pola tata kelola proyek modul ini diterapkan persis pada skala tim:

1. **Monorepo Berbagi Kontrak & Validasi**: selain aplikasi utama `apps/api-gateway` dan `apps/worker-notifikasi`, tim menyimpan paket `packages/shared-domain` (DTO validasi Zod/Standard Schema, konstanta kode error, fungsi perhitungan minor unit `sen`) serta `packages/db-client` (Prisma Client) yang dirujuk oleh semua service via `"workspace:*"`. Satu perubahan di skema booking langsung divalidasi oleh `pnpm -r typecheck` sebelum PR bisa di-merge!
2. **Pipeline CI/CD Cepat Menggunakan Store Cache pnpm**: GitHub Actions menggunakan caching folder store pnpm bersama **`pnpm install --frozen-lockfile`**, dilanjutkan paralel oleh **`pnpm check`** (Biome lint+format), **`pnpm -r build`**, dan **`pnpm -r test`**.
3. **Produksi Ramping dengan `pnpm deploy --prod`**: saat membangun container Docker multi-stage, setelah tahap build menghasilkan folder `dist/`, perintah `pnpm --filter @rekaan/app deploy --prod /app/prod` merakit direktori rilis produksi bersih berisi hanya kode terkompilasi plus `dependencies` produksi tanpa membawa satu file pun dari `devDependencies`.

```
Pipeline Monorepo pnpm Workspace (salon-melati-rekaan & studio-senja-rekaan)
  1. pnpm install --frozen-lockfile     (verifikasi SHA-512 pnpm-lock.yaml persis)
  2. pnpm run check && pnpm run typecheck (Biome lint/format + tsgo strict semua paket)
  3. pnpm -r build && pnpm -r test      (compile @rekaan/domain -> @rekaan/app + node --test)
  4. pnpm deploy --prod                 (artefak container ramping tanpa devDependencies)
```

Fondasi monorepo `pnpm workspace`, pemahaman ESM vs CommonJS, `tsconfig.base.json`, serta linter otomatis ini mempersiapkan proyek Anda masuk ke unit testing profesional menggunakan **Vitest** dan struktur **TDD** di Modul 15.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Jembatan ESM + CommonJS (`interop.ts`)**: Buat modul `solusi/latihan-1/interop.ts` bertipe ESM yang memuat modul CommonJS lama `aturan-lama.cjs` memakai `createRequire(import.meta.url)` untuk menghitung nilai akhir setelah potongan `5_000_00` sen bila subtotal minimal `25_000_00` sen.
   *Kriteria selesai:* `hitungNetoSen(30_000_00)` mengembalikan `25_000_00` dan lulus `tsc` maupun `node --test`. Pembanding: [interop.ts](./solusi/latihan-1/interop.ts) dan [interop.test.ts](./solusi/latihan-1/interop.test.ts).

2. **Latihan 2 · Pewarisan `tsconfig.base.json` & Mode Build (`ringkas-booking.ts`)**: Susun `tsconfig.base.json`, `tsconfig.json` (`noEmit: true`), dan `tsconfig.build.json` (`outDir: ./dist`) di `solusi/latihan-2/` untuk mengompilasi `src/ringkas-booking.ts`.
   *Kriteria selesai:* Kedua konfigurasi lolos `tsc`, `dist/ringkas-booking.js` berhasil di-build, dan unit test `formatBookingLabel('SMR-77', 120_000_00)` menghasilkan `'BOOKING_OK | SMR-77=12000000'`. Pembanding: [ringkas-booking.ts](./solusi/latihan-2/src/ringkas-booking.ts) dan [ringkas-booking.test.ts](./solusi/latihan-2/test/ringkas-booking.test.ts).

3. **Latihan 3 · Struktur Paket Modular dengan `exports` (`layanan.ts`)**: Susun paket di `solusi/latihan-3/` (`package.json` memiliki `"exports": { "./layanan": "./src/layanan.ts" }`, `src/domain.ts`, dan `src/layanan.ts`) untuk menjumlahkan tarif minor unit `sen` secara terpisah antar-lapisan.
   *Kriteria selesai:* `ringkasPaketStudio` dengan dua slot (`150_000_00` + `250_000_00`) mengembalikan `'PAKET_MODULAR_OK | totalSen=40000000'` serta lulus `tsc` dan `node --test`. Pembanding: [layanan.ts](./solusi/latihan-3/src/layanan.ts) dan [layanan.test.ts](./solusi/latihan-3/test/layanan.test.ts).

4. **Latihan 4 · Aplikasi CLI Validator Manifest `package.json` (`cek-manifest-cli.ts`)**: Buat program CLI TypeScript di `solusi/latihan-4/src/cek-manifest-cli.ts` yang membaca berkas JSON path argumen pertama, memvalidasi `name`, format semver `version`, `"type": "module"`, dan objek `scripts`.
   *Kriteria selesai:* Menerima `kode/package.json` mencetak `MANIFEST_OK | belajar-modul-14-workspace@1.0.0` (`exit 0`), sedangkan manifest rusak atau tidak ditemukan keluar kode `2` dan seluruh test lulus. Pembanding: [cek-manifest-cli.ts](./solusi/latihan-4/src/cek-manifest-cli.ts) dan [cek-manifest-cli.test.ts](./solusi/latihan-4/test/cek-manifest-cli.test.ts).

---

## Ringkasan

- Kelola konfigurasi proyek Node.js/TypeScript di [package.json](../../../05-lampiran/glosarium.md#package-json), patuhi aturan [semantic versioning](../../../05-lampiran/glosarium.md#semantic-versioning), serta commit selalu [lockfile](../../../05-lampiran/glosarium.md#lockfile) `pnpm-lock.yaml` agar instalasi memakai [pnpm](../../../05-lampiran/glosarium.md#pnpm) bersifat deterministik dan bebas [phantom dependency](../../../05-lampiran/glosarium.md#phantom-dependency).
- Utamakan standar [ESM](../../../05-lampiran/glosarium.md#esm) (`"type": "module"`, `"exports"`) dan pakai `createRequire` hanya sebagai jembatan eksplisit ke library lama [CommonJS](../../../05-lampiran/glosarium.md#commonjs) (`.cjs`).
- Bagikan aturan compiler ketat (`nodenext`, `strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) lewat pewarisan [tsconfig.json](../../../05-lampiran/glosarium.md#tsconfig) (`tsconfig.base.json`), jaga konsistensi kode dengan [linter](../../../05-lampiran/glosarium.md#linter) + formatter (**Biome** atau **ESLint + Prettier**), serta pisahkan batas paket monorepo memakai `pnpm-workspace.yaml`.

---

## Referensi resmi

- [Node.js Documentation — Packages, `"exports"`, ESM & CommonJS Interoperability](https://nodejs.org/api/packages.html)
- [pnpm Documentation — Workspaces & Content-Addressable Store](https://pnpm.io/workspaces)
- [TypeScript Handbook — `tsconfig.json` & Module Resolution (`nodenext`)](https://www.typescriptlang.org/tsconfig/)
- [Biome Documentation — Linter & Formatter for TypeScript](https://biomejs.dev/guides/getting-started/)
- [ESLint & Prettier Documentation — Flat Config & Code Formatting](https://eslint.org/docs/latest/use/configure/configuration-files)

---

← [13 · Asynchronous & concurrency](../13-asynchronous-dan-concurrency/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) →
