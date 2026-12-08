<!-- status:draft -->
# Modul 01 · Persiapan & program pertama

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** [F01 · Cara kerja komputer & program](../../../00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), [F02 · Terminal & lingkungan kerja](../../../00-fondasi/F02-terminal-dan-lingkungan-kerja/README.md), serta instalasi Node.js 26 LTS, pnpm, dan VS Code sesuai [SETUP.md bagian 6](../../../SETUP.md#6-track-nestjs-nodejs-26-dan-pnpm).

Modul ini membekali Anda langkah demi langkah menyiapkan Node.js 26 LTS, pnpm, dan compiler TypeScript 7 (`tsc`), memahami hubungan V8, Node.js, dan *type stripping* native, menyusun konfigurasi `tsconfig.json` yang aman, serta menjalankan dan men-debug program penjadwalan booking pertama Anda. Fondasi ini sangat menentukan karena aplikasi NestJS di Bagian II bergantung penuh pada disiplin konfigurasi TypeScript dan sistem modul ESM Node.js.

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memverifikasi kesiapan Node.js 26 LTS dan pnpm serta memahami kenapa Corepack tidak lagi dipakai.
2. Menjelaskan perbedaan peran JavaScript dan TypeScript, termasuk konsep *type erasure* saat runtime.
3. Menjelaskan alur kerja mesin V8 (Ignition, Maglev/TurboFan JIT), runtime Node.js (libuv), serta memakai Node REPL untuk eksperimen cepat.
4. Menyusun konfigurasi `tsconfig.json` dan `tsconfig.build.json` modern untuk `module: "nodenext"`, `strict: true`, serta `"types": ["node"]` pada TypeScript 7.
5. Menjalankan berkas `.ts` secara langsung memakai *type stripping* Node.js 26 sekaligus memahami batasan sintaks non-erasable dan kewajiban menjalankan `tsc --noEmit`.
6. Memasang breakpoint dan menjalankan sesi debug berkas `.ts` di VS Code.

---

## Konsep

### Masalah yang diselesaikan

Bayangkan tim startup Anda sedang membangun backend SaaS multi-tenant **SaaS Booking Multi-tenant** untuk mengelola jadwal salon, barbershop, dan studio foto di Indonesia (dengan tenant fiktif seperti `salon-melati-rekaan` dan `studio-senja-rekaan`). Jika tim langsung menulis backend memakai JavaScript biasa tanpa tipe statis atau langsung menyalin proyek NestJS tanpa memahami fondasi runtime-nya, empat masalah klasik hampir pasti terjadi:

- **Bug tersembunyi sampai menimpa pelanggan:** Sebuah fungsi menerima tarif booking dalam bentuk teks `"150000"` alih-alih angka `150000`, atau salah mengetik nama field `slot.mulaiUtc` padahal kontraknya `slot.mulaiUtcIso`. Tanpa pengecekan tipe statis sebelum program dijalankan, bug itu diam saja sampai request nyata datang dari frontend.
- **Salah paham antara menjalankan `.ts` langsung vs build production:** Di Node.js 26, berkas `.ts` dapat langsung dijalankan tanpa langkah build terpisah lewat `node file.ts`. Pemula kerap menyangka Node sudah mengecek kesalahan tipe seperti compiler, padahal Node hanya **menghapus** anotasi tipe tersebut begitu saja.
- **Konfigurasi `tsconfig.json` warisan:** Tutorial lama menaruh target ES5/CommonJS yang menolak `import` ESM modern atau justru mengabaikan pengaturan `"types": ["node"]` yang wajib pada TypeScript 7 sehingga `process` dan `node:test` gagal terdeteksi.
- **Kebingungan memisahkan kode sumber dan hasil compile:** Berkas `.js` hasil kompilasi menumpuk di folder `src/`, mengaburkan mana berkas yang diedit dan mana keluaran build.

Modul ini menata pemahaman dari dasar memakai **Node.js 26 LTS**, **pnpm 10+**, dan **TypeScript 7.0.x**.

### Menyiapkan Node.js 26 LTS, pnpm, dan VS Code

Ikuti panduan instalasi lengkap via **nvm-windows** dan pemasangan **pnpm** di [SETUP.md bagian 6](../../../SETUP.md#6-track-nestjs-nodejs-26-dan-pnpm), lalu periksa kedua alat tersebut di terminal PowerShell 7:

```powershell
node --version
pnpm --version
```

Pastikan `node --version` menampilkan `v26.x` (dukungan LTS aktif hingga April 2029) dan `pnpm --version` berada di lini `10.x` atau lebih baru.

Dua catatan penting ekosistem modern yang kerap membingungkan bila membaca panduan lama:

1. **Corepack tidak lagi dibundel sejak Node.js 25.** Panduan lama menyuruh mengetik `corepack enable` setelah menginstal Node. Di Node.js 26, pasang `pnpm` secara langsung lewat `winget install -e --id pnpm.pnpm` (atau `npm install -g pnpm`).
2. **pnpm sebagai package manager standar track ini.** Dibandingkan `npm`, pnpm menyimpan setiap versi paket satu kali di store global dan menautkannya secara ketat lewat hardlink/symlink ke `node_modules/`. Hasilnya jauh lebih hemat disk dan mencegah **phantom dependency** (mengimpor library yang sebenarnya tidak Anda catat di `package.json`).

### JavaScript vs TypeScript dan konsep *type erasure*

**JavaScript** adalah bahasa pemrograman berjenis *dynamic typing*: tipe data baru diketahui ketika nilai masuk ke variabel saat kode sedang dieksekusi oleh browser atau Node.js. Fleksibel untuk skrip pendek, tetapi berisiko tinggi pada backend bernilai finansial.

**TypeScript** bukan mesin eksekusi baru yang menggantikan JavaScript. Ia adalah lapisan sistem tipe statis di atas sintaks JavaScript. Tugas utamanya memeriksa kontrak antardata **sebelum** kode dijalankan (pada tahap *editor tooling* dan *type checking* di CI).

Ketika kode TypeScript diubah menjadi kode siap eksekusi untuk Node.js, seluruh deklarasi tipe (`interface`, `type`, parameter `: number`, dan `import type`) dibuang total karena mesin V8 hanya mengeksekusi JavaScript standar. Proses pelucutan informasi tipe statis dari kode sumber inilah yang disebut **type erasure**. Konsekuensinya sangat penting untuk selalu diingat: pada saat runtime, sebuah `interface SlotBooking` **tidak lagi eksis di memori**! Tipe statis melindungi kode sebelum dijalankan, tetapi data eksternal yang datang dari body HTTP atau database tetap wajib divalidasi di runtime (yang nanti Anda pelajari memakai Zod di Bagian II).

### V8, runtime Node.js, dan Node REPL

Banyak pemula menyamakan "V8" dengan "Node.js", padahal keduanya adalah dua lapisan berbeda yang saling melengkapi:

```mermaid
flowchart LR
    TS["File Sumber TS<br/>halo-booking.ts"] --> CHK["TypeScript Compiler tsc<br/>Cek tipe & lint statis"]
    TS --> STRIP["Node 26 Native Runner<br/>Type stripping erasable"]
    CHK --> JS["JavaScript ESM<br/>dist/halo-booking.js"]
    STRIP --> V8["Mesin V8<br/>Ignition → TurboFan JIT"]
    JS --> V8
    V8 --> NODE["Runtime Node.js<br/>libuv Event Loop, fs, net, crypto"]
    NODE --> CPU["Sistem Operasi & CPU"]
```

Mari lihat peran masing-masing komponen saat program TypeScript/Node.js Anda bekerja:

1. **V8 Engine:** Mesin JavaScript open source buatan Google (juga dipakai Chromium/Chrome). V8 mengompilasi kode JavaScript Anda ke bytecode internal V8 melalui **Ignition** interpreter agar startup secepat kilat, lalu menyadap fungsi yang dipanggil berulang ke compiler **JIT (Maglev / TurboFan)** untuk mengoptimalkannya menjadi instruksi mesin CPU x64/ARM64. V8 sendiri hanya mengerti bahasa inti ECMAScript (`Array`, `Map`, `Promise`, `Date`) — ia tidak tahu apa-apa tentang cara membaca berkas disk, membuka port TCP HTTP, atau membaca variabel lingkungan sistem operasi.
2. **Runtime Node.js + `libuv`:** Membungkus V8 dengan library C/C++ dan **event loop `libuv`** agar JavaScript dapat berjalan sebagai server backend penuh (`node:fs`, `node:http`, `node:crypto`, `process.env`, `node:test`).
3. **Node REPL (*Read-Eval-Print Loop*):** Cukup ketik `node` di terminal tanpa nama berkas untuk membuka prompt interaktif `>`. Anda bisa langsung menguji perilaku `Math.trunc`, format tanggal `Intl.DateTimeFormat`, atau ekspresi regular secara instan, lalu mengetik `.exit` saat selesai.

### TypeScript compiler (`tsc`) dan anatomi `tsconfig.json`

Untuk memeriksa tipe seluruh berkas proyek atau mengubah kode TypeScript menjadi JavaScript murni siap deploy, ekosistem memakai compiler resmi TypeScript bernama **`tsc`** (pada fase ini kita menyematkan **TypeScript `7.0.2`** bersama `@types/node` versi `26.6.11` di `devDependencies`).

Perilaku `tsc` dikendalikan sepenuhnya oleh file konfigurasi **`tsconfig.json`**. Berikut setelan modern yang kita pakai sebagai pijakan awal di `kode/`:

Di dalam file `kode/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

Pahami alasan di balik setiap properti penting pada konfigurasi di atas:

- **`strict: true`**: Mengaktifkan seluruh pemeriksaan ketat sekaligus (termasuk `strictNullChecks` dan `noImplicitAny`), sehingga compiler melarang Anda mengakses properti pada nilai yang mungkin `undefined` atau membiarkan parameter bertipe `any` diam-diam.
- **`module: "nodenext"` & `moduleResolution: "nodenext"`**: Menyelaraskan cara `tsc` mencari dan menyelesaikan path modul agar 100% cocok dengan aturan **ECMAScript Modules (ESM)** asli di Node.js modern (`"type": "module"` di `package.json`).
- **`types: ["node"]`**: **Sangat krusial sejak TypeScript 6/7!** Pada versi TypeScript lama, seluruh paket di `node_modules/@types/*` otomatis dimuat ke ruang global. Mulai TypeScript 7, `types` secara bawaan kosong (`[]`) agar lebih cepat dan prediktif. Jika baris ini lupa ditulis, `tsc` akan menolak `process`, `console` konteks Node, maupun impor `node:test` dengan error `TS2591`.
- **`noEmit: true` + `allowImportingTsExtensions: true`**: Mengizinkan Anda menulis `import ... from "./format-jadwal.ts"` memakai ekstensi `.ts` asli agar bisa dieksekusi langsung oleh Node.js 26 sambil tetap memeriksa tipe lewat `tsc --noEmit`.
- **`erasableSyntaxOnly: true` & `verbatimModuleSyntax: true`**: Melarang sintaks non-erasable TypeScript lama (seperti `enum` runtime dan `namespace` berisi nilai) serta memaksa import tipe ditulis eksplisit sebagai `import type`. Kedua aturan ini memastikan berkas sumber Anda kompatibel murni dengan *type stripping* Node.js 26.

Lalu bagaimana jika kita ingin menghasilkan folder JavaScript `dist/` untuk server container tanpa mengubah kenyamanan impor `.ts` di source? Kita cukup menambahkan berkas pendamping `tsconfig.build.json` yang mewarisi (`extends`) setelan utama dan mengaktifkan **`rewriteRelativeImportExtensions: true`**, yang otomatis mengubah `./format-jadwal.ts` menjadi `./format-jadwal.js` pada berkas keluaran di `dist/`!

### Eksekusi langsung `.ts` di Node.js 26 (*native type stripping*) dan batasannya

Sejak Node.js 22 eksperimental lalu stabil penuh secara default di Node.js 24 dan **Node.js 26 LTS**, Anda dapat menjalankan program TypeScript langsung tanpa tool pihak ketiga seperti `ts-node` atau `tsx`:

```powershell
node .\src\halo-booking.ts
```

Saat memuat berkas `.ts`, Node.js mengganti setiap bagian anotasi tipe dengan spasi kosong (*type stripping*) tanpa menggeser nomor baris sehingga stack trace error tetap menunjuk tepat ke nomor baris asli berkas `.ts` Anda!

Namun ada **dua batasan kritis** yang wajib Anda kuasai sejak hari pertama:

1. **Node.js 26 hanya menghapus tipe, BUKAN memeriksa tipe!** Jika Anda secara keliru mengirim string ke parameter yang seharusnya `number`, `node src/file.ts` tetap nekat berjalan selama sintaks JavaScript-nya sah. Oleh karena itu, langkah **`tsc --noEmit` wajib tetap dijalankan di editor dan pipeline CI**.
2. **Sintaks TypeScript yang menghasilkan kode runtime baru tidak didukung oleh type stripping murni.** Contoh sintaks non-erasable meliputi `enum` klasik, `namespace` dengan logika runtime, dan *constructor parameter properties* (`constructor(private readonly service: BookingService)`). Nanti di Bagian II saat Anda masuk ke NestJS yang memakai decorator serta class DI metadata, Anda tetap memakai compiler/bundler TypeScript atau flag transpiler standar. Untuk seluruh modul Bahasa di Bagian I yang mengaktifkan `"erasableSyntaxOnly": true`, kita memakai pola modern seperti string literal union (`type Status = "TERKONFIRMASI" | "DIBATALKAN"`) yang jauh lebih ringkas dan aman di kedua mode.

### Debugging berkas `.ts` di VS Code

Dibanding menumpuk puluhan `console.log`, VS Code dapat memasang breakpoint langsung pada berkas `.ts` Anda berkat kestabilan nomor baris milik *type stripping* Node.js 26 maupun source maps bila memakai `dist/`:

- Letakkan kursor pada baris di editor dan tekan **F9** (atau klik di kiri nomor baris) untuk memasang **breakpoint**.
- Gunakan terminal **JavaScript Debug Terminal** bawaan VS Code (buka panel Terminal → klik tanda panah `v` di sebelah ikon `+` → pilih *JavaScript Debug Terminal*), lalu jalankan `node .\src\ringkasan-slot.ts studio-senja-rekaan` atau `pnpm test` seperti biasa! VS Code otomatis menempelkan debugger dan berhenti di breakpoint `.ts` Anda tanpa perlu konfigurasi rumit.
- Untuk skenario berulang dengan argumen tertentu, simpan profil di `.vscode/launch.json` sehingga tim cukup menekan **F5**.

---

## Praktik

Semua kode di bagian ini ada secara lengkap di folder [kode/](kode/README.md). Ketik ulang berkas contoh di folder latihan pribadi Anda terlebih dahulu, jalankan tiap perintah di PowerShell 7, lalu bandingkan dengan berkas asli di `kode/`.

### Langkah 1 · Memasang `typescript` dan `@types/node` dengan `pnpm`

Buat folder kerja latihan (di luar folder materi), lalu siapkan `package.json` dengan flag `"type": "module"` serta versi dependency yang ter-pin rapi.

Di dalam file `kode/package.json`:

```json
{
  "name": "belajar-persiapan",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "start": "node src/halo-booking.ts",
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "test": "node --test \"test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "26.6.11",
    "typescript": "7.0.2"
  }
}
```

Jalankan instalasi dependency pengembangan lewat pnpm dan periksa versi compiler yang terpasang:

```powershell
pnpm install
pnpm exec tsc --version
```

Pastikan keluaran `tsc --version` menunjukkan `Version 7.0.2` (atau versi TS 7 terbaru di lockfile proyek Anda).

### Langkah 2 · Menyusun `tsconfig.json` dan `tsconfig.build.json`

Buat `tsconfig.json` untuk editor dan pemeriksaan `tsc --noEmit`, lalu tambahkan `tsconfig.build.json` terpisah untuk meng-compile hasil ke folder `dist/`.

Di dalam file `kode/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

Di dalam file `kode/tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noEmit": false,
    "rootDir": "src",
    "outDir": "dist",
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src/**/*.ts"]
}
```

Perhatikan bagaimana `tsconfig.build.json` mengeset `outDir: "dist"` dan `rewriteRelativeImportExtensions: true` agar hasil `.js` terisolasi bersih dari kode sumber `.ts`.

### Langkah 3 · Menulis kode penjadwalan slot booking dalam berkas terpisah

Buat berkas `src/format-jadwal.ts` yang mendefinisikan interface `SlotBooking`, fungsi format tarif memakai integer sen (`tarifSen`, bukan floating-point rupiah!), serta konversi timestamp UTC (`mulaiUtcIso`) ke zona `Asia/Jakarta` (WIB):

```typescript
// File: src/format-jadwal.ts
// Utilitas murni untuk memformat jadwal slot booking (dapat langsung dieksekusi Node.js 26).

export interface SlotBooking {
  readonly tenantSlug: string;
  readonly namaLayanan: string;
  readonly mulaiUtcIso: string;
  readonly tarifSen: number;
}

export function formatTarifRupiah(tarifSen: number): string {
  const rupiah = Math.trunc(tarifSen / 100);
  return `Rp ${rupiah.toLocaleString("id-ID")}`;
}

export function formatSlotWib(slot: SlotBooking): string {
  const waktu = new Date(slot.mulaiUtcIso);
  if (Number.isNaN(waktu.getTime())) {
    throw new RangeError(`Timestamp UTC tidak valid: ${slot.mulaiUtcIso}`);
  }
  const waktuWib = waktu.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `[${slot.tenantSlug}] ${slot.namaLayanan} · ${waktuWib} WIB · ${formatTarifRupiah(slot.tarifSen)}`;
}
```

Selanjutnya buat berkas titik masuk utama `src/halo-booking.ts` dan skrip CLI berargumen `src/ringkasan-slot.ts`. Perhatikan kita memakai `import type { SlotBooking }` untuk jenis murni agar mematuhi `"verbatimModuleSyntax": true`:

```typescript
// File: src/halo-booking.ts
// Jalankan langsung tanpa build step lewat type stripping Node.js 26: node src/halo-booking.ts

import { formatSlotWib, type SlotBooking } from "./format-jadwal.ts";

const slotContoh: SlotBooking = {
  tenantSlug: "salon-melati-rekaan",
  namaLayanan: "Potong & Styling",
  mulaiUtcIso: "2026-12-08T07:00:00Z",
  tarifSen: 15_000_000, // Rp 150.000 disimpan dalam minor unit sen (integer!)
};

console.log("=== Pratinjau Jadwal SaaS Booking ===");
console.log(formatSlotWib(slotContoh));
console.log(`Node.js runtime : ${process.version}`);
```

```typescript
// File: src/ringkasan-slot.ts
// Membaca argumen CLI (`--tenant <slug>`) dan menampilkan status kuota booking dengan exit code jelas.

import { formatSlotWib, type SlotBooking } from "./format-jadwal.ts";

const jadwalHariIni: readonly SlotBooking[] = [
  {
    tenantSlug: "salon-melati-rekaan",
    namaLayanan: "Potong & Styling",
    mulaiUtcIso: "2026-12-08T03:00:00Z",
    tarifSen: 15_000_000,
  },
  {
    tenantSlug: "studio-senja-rekaan",
    namaLayanan: "Sesi Foto Produk",
    mulaiUtcIso: "2026-12-08T06:30:00Z",
    tarifSen: 45_000_000,
  },
];

const argTenant = process.argv[2]?.trim().toLowerCase();
const hasil = argTenant
  ? jadwalHariIni.filter((s) => s.tenantSlug === argTenant)
  : jadwalHariIni;

if (hasil.length === 0) {
  console.error(`Tidak ada jadwal untuk tenant '${argTenant}'.`);
  process.exitCode = 1;
} else {
  for (const item of hasil) {
    console.log(formatSlotWib(item));
  }
}
```

Jalankan langsung kedua file tersebut memakai Node.js 26 tanpa build:

```powershell
pnpm start
node .\src\ringkasan-slot.ts studio-senja-rekaan
```

### Langkah 4 · Memeriksa tipe (`tsc --noEmit`), build ke `dist/`, dan menjalankan unit test bawaan

Sekarang jalankan pemeriksa tipe TypeScript, compile ke JavaScript murni di `dist/`, dan uji jalankan hasil kompilasinya:

```powershell
pnpm run typecheck
pnpm run build
node .\dist\halo-booking.js
```

Terakhir, tambahkan berkas pengujian otomatis di `test/format-jadwal.test.ts` memakai module test runner bawaan Node.js (`node:test` dan `node:assert/strict`) yang juga dijalankan langsung tanpa compiler tambahan:

```typescript
// File: test/format-jadwal.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { formatSlotWib, formatTarifRupiah } from "../src/format-jadwal.ts";

test("formatTarifRupiah mengonversi sen integer menjadi format Rupiah tanpa float", () => {
  assert.equal(formatTarifRupiah(15_000_000), "Rp 150.000");
});

test("formatSlotWib menampilkan tenant, layanan, dan waktu WIB dari input UTC", () => {
  const hasil = formatSlotWib({
    tenantSlug: "klinik-anggrek-rekaan",
    namaLayanan: "Facial Dasar",
    mulaiUtcIso: "2026-12-08T07:30:00Z",
    tarifSen: 20_000_000,
  });
  assert.match(hasil, /\[klinik-anggrek-rekaan\]/);
  assert.match(hasil, /Facial Dasar/);
  assert.match(hasil, /14\.30 WIB|14:30 WIB/);
});

test("formatSlotWib melempar RangeError jika timestamp tidak valid", () => {
  assert.throws(
    () =>
      formatSlotWib({
        tenantSlug: "demo",
        namaLayanan: "Tes",
        mulaiUtcIso: "bukan-tanggal",
        tarifSen: 100,
      }),
    RangeError
  );
});
```

### Menjalankan dan menguji

Jalankan suite unit test dan skrip verifikasi `uji.ps1` di folder `kode/`:

```powershell
pnpm test
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan dari `uji.ps1`:

```text
LULUS  kode/typecheck (tsc --noEmit)
LULUS  kode/build & run dist (tsconfig.build.json)
LULUS  kode/start native type stripping (halo-booking.ts & ringkasan-slot.ts)
LULUS  kode/test (node --test)
LULUS  solusi/latihan-1 (typecheck + node --test)
LULUS  solusi/latihan-2 (typecheck + node --test)
LULUS  solusi/latihan-3 (typecheck + node --test)
LULUS  solusi/latihan-4 (typecheck + node --test)
LULUS  solusi/latihan-4 CLI exit codes (0, 1, 2)
SEMUA LULUS (9/9 pemeriksaan Modul 01 TypeScript).
```

---

## Konvensi & best practice production

1. **Aktifkan `"strict": true` dan jangan toleransi `any` diam-diam sejak baris pertama.** Seluruh manfaat TypeScript menguap jika tipe dipaksa menjadi `any` untuk membungkam error compiler. Pada TypeScript 7, sertakan pula `"types": ["node"]` secara eksplisit di `tsconfig.json` proyek backend Anda.
2. **Jangan pernah mematikan `tsc --noEmit` hanya karena Node 26 bisa langsung menjalankan `.ts`.** Jalankan selalu `pnpm run typecheck` sebelum commit dan wajibkan langkah itu di pipeline CI (GitHub Actions) agar pelanggaran kontrak tipe memblokir pull request sebelum deploy.
3. **Simpan nilai uang sebagai bilangan bulat minor unit (sen) atau `bigint`, bukan floating-point rupiah.** Berbeda dengan C# (`decimal`) dan Java (`BigDecimal`), JavaScript dan TypeScript hanya memiliki tipe `number` berbasis IEEE 754 float-64 secara bawaan. Menyimpan Rp 150.000 sebagai `15_000_000` sen integer memungkinkan operasi penjumlahan, pengurangan, dan pembagian persentase bebas galat biner (`0.1 + 0.2 !== 0.3`).
4. **Gunakan `process.exitCode = 1` daripada langsung memanggil `process.exit(1)` kecuali kasus darurat fatal.** Menyetel `process.exitCode` membiarkan aliran output (`stdout`/`stderr`) serta buffer log Node.js selesai ditulis bersih ke disk/container sebelum proses berakhir.

> [!IMPORTANT]
> **Di production:** jangan pernah menjalankan aplikasi produksi dengan `package.json` yang tidak ter-pin atau men-commit folder `node_modules/` dan `dist/` ke Git. Selalu commit `pnpm-lock.yaml`, jalankan `pnpm install --frozen-lockfile` lalu `tsc` build ke `dist/` di stage build Docker, dan jalankan container produksi murni dari berkas `.js` terkompilasi tanpa memasang `typescript` maupun `devDependencies` di image runtime.

> [!NOTE]
> **Yang baru di versi berikutnya:** Mulai Node.js 26 dan TypeScript 7 (kompiler berkecepatan tinggi generasi baru dari tim TypeScript), alur eksekusi lokal skrip TypeScript jauh lebih ringkas tanpa bundler tambahan, namun tetap mengikuti kontrak tipe penuh lewat `tsc`. Perubahan fitur TypeScript dan Node.js minor selanjutnya tetap mengikuti baseline Node.js 26 LTS di seluruh track NestJS.

---

## Kesalahan umum (anti-pattern)

### 1. Lupa `"types": ["node"]` pada `tsconfig.json` di TypeScript 7

Developer yang menyalin `tsconfig.json` lama dari TypeScript 5 atau membiarkan opsi `types` tidak diisi kerap terkejut saat `tsc --noEmit` menolak pengenal bawaan Node.

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "strict": true
  }
}
```

Akibatnya, meskipun `@types/node` sudah terpasang di `package.json`, `tsc` versi 7 menghentikan pemeriksaan dengan error `TS2591: Cannot find name 'process'` dan gagal membaca modul `node:test`.

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true
  }
}
```

### 2. Mengandalkan `node file.ts` tanpa menjalankan `tsc --noEmit`

Pemula melihat `node src/halo-booking.ts` berjalan sukses dan langsung beranggapan seluruh kode sudah bebas bug tipe.

```typescript
// File: contoh-salah.ts (Pseudo-code, salah)
function tambahMenit(awal: number, tambah: number): number {
  return awal + tambah;
}
// Kesalahan tipe nyata: "30" adalah string, bukan number!
console.log(tambahMenit(10, "30" as any));
```

Akibatnya, `node` menggugurkan tipe saat startup dan mengeksekusi penjumlahan JS biasa `"10" + "30"` (atau `10 + "30" = "1030"`!), menyebabkan hitungan durasi slot atau harga di runtime melenceng tanpa pernah memberi peringatan. Perbaikan yang benar adalah menghapus seluruh `as any` dan mewajibkan `tsc --noEmit` lulus di setiap perubahan kode.

### 3. Memakai sintaks TypeScript non-erasable pada proyek *type stripping*

Menulis `enum` TypeScript klasik atau *parameter properties* membuat berkas `.ts` gagal dieksekusi oleh `node` secara langsung:

```typescript
// Pseudo-code (salah untuk mode erasableSyntaxOnly / Node native runner)
enum StatusBooking {
  TERKONFIRMASI = "TERKONFIRMASI",
  DIBATALKAN = "DIBATALKAN",
}
```

Akibatnya, Node.js berhenti dengan `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` (dan `tsc` dengan `"erasableSyntaxOnly": true` memblokirnya dengan `TS1294`) karena `enum` perlu diubah menjadi objek JS di runtime.

```typescript
// Benar: union type literal murni terhapus bersih saat type stripping tanpa kode ekstra di runtime
export type StatusBooking = "TERKONFIRMASI" | "DIBATALKAN";
```

> [!WARNING]
> **Jebakan:** berbeda dengan C# dan Java yang menyimpan tipe `decimal`/`BigDecimal` di dalam runtime, JavaScript di V8 **tidak** menghilangkan bug pembulatan float hanya karena Anda menulis `: number` di TypeScript! Penulisan `0.1 + 0.2` pada `: number` tetap menghasilkan `0.30000000000000004` di runtime. Untuk seluruh tarif layanan, DP, dan komisi di backend Node.js/TypeScript, gunakan bilangan bulat minor unit (sen) atau `bigint`.

---

## Di dunia nyata

Di startup teknologi, SaaS B2B, dan software house di Indonesia yang memakai stack TypeScript/Node.js:

- **Satu bahasa antara frontend & backend mempercepat pengiriman fitur:** Tim produk dapat berbagi skema validasi kontrak API dan definisi tipe domain (`SlotBooking`, `Tenant`) langsung antar aplikasi web (Next.js/React/Angular) dan layanan backend NestJS di dalam monorepo tanpa menulis ulang struktur JSON secara manual.
- **Disiplin konfigurasi ESM & `strict: true` menjadi pembeda kualitas tim:** Proyek startup yang tumbuh cepat sering menumpuk ribuan baris kode dengan `any` dan modul CommonJS (`require`) yang menyulitkan refactoring setelah 1 tahun. Tim berpengalaman mewajibkan `strict: true`, linting impor ESM murni, dan unit test runner cepat sejak commit pertama.
- **Menjaga kesadaran beban CPU pada Event Loop Node.js:** Karena Node.js mengeksekusi kode JavaScript di single thread V8 secara default, operasi sinkron berat atau manipulasi data jutaan baris tanpa pembagian tugas akan menahan request klien lain pada event loop yang sama (yang nanti kita bedah mendalam di Modul 13 dan Modul 51).

---

## Latihan

Kerjakan seluruh latihan di folder pribadi Anda di luar folder `kode/` dan `solusi/`. Setelah mencoba dan memverifikasi hasilnya dengan `tsc --noEmit` serta `node --test`, bandingkan dengan solusi referensi di [solusi/latihan-1/](solusi/latihan-1/README.md) sampai `latihan-4/`.

1. **[Dasar]** Buat skrip tunggal `kartu-slot.ts` beserta berkas uji `kartu-slot.test.ts` dengan `interface KartuSlot` (`kodeSlot`, `namaLayanan`, `hargaSen`, `tersedia`) dan fungsi murni `formatKartuSlot(slot)` yang menampilkan tarif dalam Rupiah integer serta status `[TERSEDIA]` atau `[PENUH]`. Jalankan file langsung memakai Node.js 26 (`node .\kartu-slot.ts`).
   - *Kriteria selesai:* `node .\kartu-slot.ts` berjalan tanpa compile terpisah, `tsc --noEmit` lulus tanpa error, dan test `node --test` lulus.
2. **[Menengah]** Buat CLI utilitas `src/hitung-diskon.ts` yang menerima `<tarifRupiah>` dan `<diskonPersen>` (bilangan bulat `0..100`) dari `process.argv`, menghitung potongan secara eksak di satuan sen (`Math.trunc((tarifAwalSen * diskonPersen) / 100)`), dan mengeset `process.exitCode = 1` jika argumen tidak valid. Sertakan unit test di `test/hitung-diskon.test.ts` memakai `import.meta.url` guard agar modul aman diimpor oleh test tanpa ikut mengeksekusi CLI.
   - *Kriteria selesai:* `node .\src\hitung-diskon.ts 150000 15` mencetak total bayar `Rp 127.500`, skenario persentase `> 100` melempar `RangeError` di unit test, dan `tsc --noEmit` lulus.
3. **[Menengah]** Buat program multi-file ESM (`src/slot.ts` dan `src/rekap-jadwal.ts`) dengan aturan `"erasableSyntaxOnly": true` dan `"verbatimModuleSyntax": true`. Definisikan tipe union `StatusBooking` dan interface `JadwalBooking` di `slot.ts`, lalu tulis `formatJadwalTenant(daftar, tenantSlug?)` untuk memfilter jadwal berdasarkan tenant dan mengonversi `mulaiUtcIso` ke zona `Asia/Jakarta` (WIB).
   - *Kriteria selesai:* tidak memakai `enum`, import tipe memakai `import type`, `tsc --noEmit` lulus tanpa error, dan unit test memverifikasi jam UTC `05:00` tampil sebagai `12.00 WIB` (atau `12:00 WIB`).
4. **[Tantangan]** Buat validator booking `src/validasi-booking.ts` yang menerima `<tenantSlug>`, `<utcIso>`, dan `<dpRupiah>`. Program menegakkan aturan exit code deterministik: `1` jika input kosong/timestamp tidak berakhiran `Z`/angka tidak valid, `2` jika DP di bawah minimum `Rp 50.000` (`DITOLAK_DP`) atau slot sudah terisi (`BENTROK_JADWAL`), dan `0` (`DITERIMA:`) bila seluruh validasi lolos. Buat test `test/validasi-booking.test.ts` serta siapkan konfigurasi `.vscode/launch.json` untuk men-debug salah satu skenario error di VS Code.
   - *Kriteria selesai:* `tsc --noEmit` dan `node --test` lulus 4 kasus test (`0`, `2 BENTROK_JADWAL`, `2 DITOLAK_DP`, `1` timestamp salah), dan pemanggilan CLI mengembalikan exit code yang sesuai.

---

## Ringkasan

- **Node.js 26 LTS** membungkus mesin **V8** (Ignition + JIT) bersama event loop **`libuv`** untuk menjalankan JavaScript/TypeScript di server, dengan **pnpm** sebagai package manager ketat pilihan track ini.
- **TypeScript** memberi verifikasi tipe statis sebelum program berjalan dan seluruh anotasi tipenya dihapus (*type erasure*) saat berubah menjadi JavaScript untuk runtime.
- Pada **TypeScript 7**, selalu cantumkan `"types": ["node"]` pada `tsconfig.json` agar tipe global dan modul inti Node (`process`, `node:test`) dikenali oleh `tsc`.
- Node.js 26 dapat mengeksekusi file `.ts` secara langsung via *type stripping* untuk sintaks yang kompatibel dengan `"erasableSyntaxOnly": true`, namun pemeriksaan `tsc --noEmit` tetap wajib dijalankan karena Node tidak melakukan *type checking*.
- Nilai uang sejak modul pertama di TypeScript memakai integer minor unit (sen), waktu dihitung dalam UTC sebelum ditampilkan ke zona WIB, dan keluaran kegagalan CLI memakai `console.error` + `process.exitCode`.

---

## Referensi resmi

- [Node.js v26 Documentation — TypeScript Support & Type Stripping](https://nodejs.org/docs/latest/api/typescript.html)
- [TypeScript Handbook — The `tsconfig.json` Reference](https://www.typescriptlang.org/tsconfig/)
- [Node.js Test Runner (`node:test`) Documentation](https://nodejs.org/docs/latest/api/test.html)
- [pnpm Documentation & CLI Reference](https://pnpm.io/cli/install)
- [VS Code Node.js Debugging Guide](https://code.visualstudio.com/docs/nodejs/nodejs-debugging)

---

[Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) →
