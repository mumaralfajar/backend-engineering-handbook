<!-- status:draft -->

# Modul 04 · Method & function

**Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan sintaks, hoisting, dan perilaku ketiga bentuk fungsi TypeScript/JavaScript: **function declaration**, **function expression**, dan **arrow function**.
2. Menulis parameter **default**, **optional** (`?`), dan **rest** (`...`) lengkap beserta anotasi tipe parameter serta tipe nilai kembali eksplisit.
3. Mendefinisikan **function overload signature** TypeScript yang kompatibel murni dengan mode erasable Node.js 26 untuk menyempitkan tipe pengembalian sesuai kombinasi argumen.
4. Menjelaskan mekanisme **closure**, **lexical scope**, dan aturan **hoisting** (serta Temporal Dead Zone pada `const`/`let`) dalam membangun fungsi pabrik (factory function) ber-state terisolasi.
5. Mengatasi perbedaan pengikatan **`this`** antara method function biasa dan arrow function ketika dilepas sebagai callback, serta menyusun algoritma **rekursi** dengan base case dan batas kedalaman (`maxDepth`).

---

## Konsep

Saat kode layanan penjadwalan **salon-melati-rekaan** dan **studio-senja-rekaan** berkembang dari validasi satu slot booking menjadi penghitungan bundel paket bridal bertingkat, format durasi dua arah, hingga pembuat kalkulator tarif khusus per cabang tenant, seluruh logika dipecah ke dalam function modular yang dapat dipanggil ulang dan diuji terpisah oleh `node:test`.

Berbeda dari C# dan Java di mana method hampir selalu menempel di dalam `class`, TypeScript dan JavaScript memperlakukan function sebagai **first-class citizen** (nilai kelas satu): sebuah function dapat disimpan ke dalam variabel `const`, dikirim sebagai argumen callback ke fungsi lain, dikembalikan sebagai hasil dari fungsi pabrik (**closure**), atau ditempelkan sebagai properti objek dengan aturan pengikatan **`this`** yang khas. Memahami perilaku runtime JavaScript tersebut bersama lapisan kontrak tipe TypeScript 7 menjadikan kode service maupun controller NestJS Anda bebas bug konteks.

### Function declaration vs function expression vs arrow function

TypeScript mendukung tiga cara utama mendeklarasikan fungsi yang punya konsekuensi langsung terhadap hoisting dan `this`:

| Bentuk penulisan | Contoh sintaks | Sifat hoisting | Pengikatan `this` | Kapan dipakai di backend |
|---|---|---|---|---|
| **Function declaration** | `export function jumlahkan(...) { ... }` | **Di-hoist penuh!** Dapat dipanggil sebelum baris deklarasi di file yang sama | Dinamis tergantung cara memanggil | Fungsi modul utama ber-export, helper logika atas-ke-bawah, dan overload signature |
| **Function expression** | `export const hitung = function (...) { ... }` | Mengikuti hoisting `const` (masuk Temporal Dead Zone; error sebelum baris definisi) | Dinamis tergantung pemanggil | Kadang dipakai bila butuh fungsi anonim atau dinamik bersyarat |
| **Arrow function** | `export const formatRp = (sen: number) => ...` | Mengikuti `const` (TDZ; tidak dapat dipanggil sebelum deklarasi) | **Leksikal** (mewarisi scope pembungkus tempat ia ditulis, tidak pernah berubah) | Callback array (`map`/`filter`), helper satu ekspresi, handler async pendek, atau fungsi di dalam closure |

Mengapa perbedaan **hoisting** penting? Ketika Anda menulis `function hitung(...)`, mesin V8 memindahkan deklarasi fungsi tersebut ke puncak module/function scope sebelum baris pertama dieksekusi—membuat file tetap mudah dibaca dari fungsi tingkat tinggi di bagian atas menuju helper pendukung di bawah. Sebaliknya, pada `const formatRp = ...`, meskipun `const`-nya dikenali, nilainya belum terinisialisasi sebelum baris eksekusi melewati deklarasi tersebut (area bernama **Temporal Dead Zone**); memanggilnya lebih awal langsung melempar `ReferenceError`.

### Parameter default, optional, rest, dan tipe kembalian eksplisit

Kontrak parameter fungsi TypeScript memadukan ergonomi JavaScript modern dengan jaminan tipe statis `tsc`:

1. **Tipe parameter dan return value eksplisit:** Walaupun TypeScript mampu meng-infer tipe kembalian otomatis dari badan fungsi, konvensi terbaik untuk setiap **exported function** adalah selalu menuliskan tipe parameter dan return value secara eksplisit (`(sen: number): string`). Ini mencegah perubahan tidak sengaja di tengah badan fungsi diam-diam mengubah kontrak API untuk selusin file pemanggil lain.
2. **Default parameter (`diskonPersen = 0`):** Jika pemanggil tidak mengirim argumen atau mengirim eksplisit **`undefined`**, nilai default langsung diterapkan—sambil tetap meloloskan angka `0` secara aman! Dengan kata kunci nilai bawaan tersebut, TypeScript secara otomatis menganggap parameter bersangkutan bersifat opsional bagi pemanggil sekaligus mengetiknya sebagai `number` (bukan `number | undefined`) di dalam badan fungsi.
3. **Optional parameter (`catatan?: string`):** Parameter opsional menerima nilai tambahan atau `undefined`, sehingga di dalam badan fungsi tipenya menjadi `string | undefined` dan wajib ditangani memakai `?.` atau `??` agar compiler `strict` puas. Seluruh parameter opsional wajib ditempatkan setelah parameter wajib.
4. **Rest parameter (`...daftarTarifSen: number[]`):** Mengumpulkan nol, satu, atau banyak argumen sisanya ke dalam sebuah array bertipe `number[]` yang dapat diiterasi dengan `for...of`. Sama seperti `params` C# dan varargs Java, rest parameter mutlak harus berada pada posisi parameter paling akhir.

### Function overload signature di TypeScript 7 (100% erasable)

Ada kalanya satu fungsi menerima dua tipe input berbeda dan mengembalikan tipe output berpasangan yang tetap ingin diketahui secara presisi oleh TypeScript—misalnya `formatLabelDurasi(95)` wajib mengembalikan **`string`** (`"1j 35m"`), sedangkan `formatLabelDurasi("95m")` wajib mengembalikan **`number`** (`95`). Bila Anda hanya menulis `(nilai: number | string): string | number`, setiap pemanggil dipaksa memeriksa ulang hasil kembalian apakah `string` atau `number`.

Solusi TypeScript adalah menulis satu atau lebih **overload signature** tepat di atas satu **implementation signature**:

- Baris atas (call signature) hanya mendefinisikan tipe publik yang terlihat dari luar (misalnya `export function formatLabelDurasi(menit: number): string;` dan `export function formatLabelDurasi(teksIsoDurasi: string): number;`). Pemanggil **hanya boleh** memanggil bentuk yang cocok dengan salah satu overload signature publik tersebut—memanggil langsung union `formatLabelDurasi(arg as string | number)` ditolak kecuali ada overload union-nya!
- Baris implementasi di bawahnya (`export function formatLabelDurasi(nilai: number | string): string | number { ... }`) menyatukan tipe secara umum dan melakukan pemeriksaan `typeof nilai === "number"` di runtime.
- Hal terbaik di Node.js 26: seluruh baris overload signature bersifat 100% tipe statis (erasable)! Ketika Node mengeksekusi berkas `.ts`, baris overload itu dihapus bersih menjadi spasi kosong tanpa jejak kode runtime ekstra.

Selain menulis fungsi langsung, TypeScript sering mengekspresikan kontrak fungsi sebagai tipe terpisah (**function type expression**) misalnya `type FormatterTarif = (sen: number) => string;` atau sebagai tipe parameter callback pada fungsi tingkat tinggi seperti `(nominalSen: number) => { label: string; totalSen: number }`. Dalam mode `"strict": true` (yang menyalakan `strictFunctionTypes`), TypeScript memastikan callback yang Anda kirimkan menerima tipe argumen yang kompatibel secara aman—mencegah bug saat callback dipanggil dengan data lebih luas dari yang diharapkan.

### Closure, lexical scope, dan perilaku `this`

Dua pilar paling menentukan dalam pemrograman backend TypeScript adalah **closure** dan perbedaan ikatan **`this`**:

```mermaid
flowchart LR
    CALL["const hitungMelati = buatPenghitungTenant('MLT', 500_000)"] --> ENV["Lexical Environment Tertutup\n(prefixTenant='MLT', biayaAdminSen=500_000, nomorUrut=0 -> 1 -> 2)"]
    ENV --> FN["Fungsi Kembalian\n(nominalSen) => { nomorUrut++; return ... }"]
    CALL2["const lepasArrow = akun.ambilTagArrow\nconst lepasBiasa = akun.ambilTagBiasa"] --> THISA["lepasArrow(): 'this'/namaTenant leksikal\nTETAP BERHASIL -> ArrowTenant:studio-senja-rekaan"]
    CALL2 --> THISB["lepasBiasa(): 'this' menjadi undefined di strict mode\nGAGAL -> TypeError!"]
```

1. **Lexical scope & Closure:** Di JavaScript/TypeScript, setiap fungsi mengingat lingkungan tempat ia **diciptakan** (lexical environment), bukan tempat ia dipanggil. Ketika `buatPenghitungTenant("MLT", 500_000)` selesai dijalankan, variabel lokal `nomorUrut` dan `biayaAdminSen` seharusnya musnah dari stack—tetapi karena arrow function yang dikembalikan tetap mereferensikan kedua variabel tersebut, V8 mempertahankan mereka di dalam objek **closure** khusus milik pemanggil tersebut. Memanggil `hitungMelati(12_000_000)` dua kali berturut-turut menaikkan `MLT#1` menjadi `MLT#2` tanpa memakai variabel global dan tetap terisolasi penuh dari instance tenant lain!
2. **`this` pada method function biasa vs arrow function:** Di dalam method objek biasa seperti `ambilTagBiasa(this: AkunSalon)`, nilai `this` ditentukan secara dinamis oleh **siapa sebelah kiri tanda titik** saat fungsi dipanggil! Saat memanggil `akun.ambilTagBiasa()`, `this` adalah `akun`. Namun begitu Anda mengirim method itu sebagai callback ke scheduler atau `setTimeout` (`const lepasBiasa = akun.ambilTagBiasa; lepasBiasa();`), sebelah kiri titik hilang sehingga di mode ESM strict nilai `this` jatuh menjadi **`undefined`** dan langsung meledak `TypeError: Cannot read properties of undefined`. Sebaliknya, **arrow function** tidak pernah memiliki `this` sendiri—ia mengikat secara statis apa pun `this` atau variabel leksikal di tempat ia didefinisikan, sehingga `const lepasArrow = akun.ambilTagArrow; lepasArrow();` tetap berjalan mulus! Secara ringkas, terdapat empat aturan penentu nilai `this` di JavaScript/TypeScript: (a) pemanggilan via objek `obj.method()` mengikat `this` ke `obj`; (b) pemanggilan fungsi biasa terlepas `fn()` menghasilkan `undefined` di strict mode; (c) `.bind(obj)` / `.call(obj)` mengunci `this` secara eksplisit; dan (d) arrow function selalu mengikuti scope leksikal saat ia dibuat tanpa bisa diubah oleh `.call()` atau `.bind()`. Memahami detail keempat aturan ini menghindarkan Anda dari bug klasik kehilangan konteks `this` saat melewatkan method controller atau service sebagai callback di NestJS.

> [!WARNING]
> **Jebakan:** melewatkan method objek biasa secara langsung sebagai callback (misalnya `daftar.map(service.hitung)` alih-alih `daftar.map((x) => service.hitung(x))`) melepaskan ikatan objek sehingga `this` bernilai `undefined` saat runtime dan memicu `TypeError` mendadak! Gunakan arrow function pembungkus atau `.bind(...)`, dan tambahkan anotasi eksplisit `this: AkunSalon` pada method biasa agar TypeScript ikut memperingatkan saat terjadi detaching di kompilasi.

### Rekursi paket layanan dengan `maxDepth` guard

Untuk menghitung total tarif dan durasi sebuah paket layanan studio/salon yang memiliki anak sub-paket bertingkat (seperti Paket Bridal -> Sesi Studio Foto -> Editing 20 Foto), fungsi rekursif memanggil dirinya sendiri bagi setiap elemen di `node.subPaket ?? []`. Sama seperti JVM dan CLR, call stack V8 memiliki kapasitas terbatas (~10.000 frame tergantung ukuran variabel lokal): melewati batas itu memicu **`RangeError: Maximum call stack size exceeded`**, dan V8 **tidak** mendukung tail-call optimization lintas engine Node.js. Selalu sertakan parameter **`kedalaman = 0`** dan batas pengaman **`maksKedalaman`** (`if (kedalaman > maksKedalaman) throw new RangeError(...)`) serta jaga agar **base case** pasti tercapai ketika daftar sub-paket kosong.

> [!IMPORTANT]
> **Di production:** pisahkan pure function (fungsi murni tanpa efek samping yang keluarannya hanya bergantung pada argumen masukannya, seperti `hitungTotalBookingSen` dan `hitungPaketRekursif`) dari fungsi ber-efek samping I/O (`console.log`, akses database, HTTP call). Fungsi murni mudah diuji ratusan kasus tanpa mocking rumit di `node:test` maupun Jest/Vitest di NestJS.

> [!NOTE]
> **Yang baru di versi berikutnya:** Berkat opsi `"erasableSyntaxOnly": true` yang hadir sejak TypeScript 5.8 dan menjadi default kuat di TypeScript 7 untuk Node.js 26, overload signature, parameter bertipe eksplisit `this: Tipe`, maupun interface kontrak tipe semuanya terhapus 100% saat dieksekusi native oleh `node`—membuktikan bahwa fitur type safety tercanggih TypeScript tetap berjalan tanpa overhead runtime apa pun.

---

## Praktik

Pada praktik modul ini, kita menjalankan modul teruji fungsi booking **salon-melati-rekaan** dan **studio-senja-rekaan** di `kode/src/fungsi-booking.ts` beserta pengemasan CLI dan suite pengujiannya.

### Langkah 1 · Kumpulan fungsi teruji (`src/fungsi-booking.ts`)

Pastikan isi `kode/src/fungsi-booking.ts` sama persis dengan kode di bawah ini:

```typescript
// File: src/fungsi-booking.ts
// Mendemonstrasikan function declaration vs expression vs arrow function,
// default/optional/rest parameter, overload signature, closure/hoisting/scope,
// perilaku 'this' di function biasa vs arrow function, serta rekursi pohon paket.

export interface SimpulPaket {
  readonly nama: string;
  readonly tarifDasarSen: number;
  readonly durasiMenit: number;
  readonly subPaket?: readonly SimpulPaket[];
}

// 1. Function declaration (mengalami hoisting sehingga bisa dipanggil sebelum baris deklarasi)
export function jumlahkanTarifSen(...daftarTarifSen: number[]): number {
  let total = 0;
  for (const sen of daftarTarifSen) {
    total += sen;
  }
  return total;
}

// 2. Function expression + parameter default dan optional
export const hitungTotalBookingSen = function (
  tarifDasarSen: number,
  diskonPersen = 0,
  catatan?: string,
): { totalSen: number; ringkasanCatatan: string } {
  const potonganSen = Math.trunc((tarifDasarSen * diskonPersen) / 100);
  const ringkasanCatatan = catatan?.trim() ? catatan.trim() : "Tanpa catatan";
  return {
    totalSen: tarifDasarSen - potonganSen,
    ringkasanCatatan,
  };
};

// 3. Arrow function ringkas
export const formatRupiahSen = (sen: number): string =>
  `Rp ${Math.trunc(sen / 100).toLocaleString("id-ID")}`;

// 4. Function overload signature (100% erasable untuk Node.js 26!)
export function formatLabelDurasi(menit: number): string;
export function formatLabelDurasi(teksIsoDurasi: string): number;
export function formatLabelDurasi(nilai: number | string): string | number {
  if (typeof nilai === "number") {
    const jam = Math.trunc(nilai / 60);
    const sisaMenit = nilai % 60;
    return `${jam}j ${sisaMenit}m`;
  }
  const angkaMenit = Number(nilai.replace(/[^0-9]/g, ""));
  if (!Number.isSafeInteger(angkaMenit) || angkaMenit <= 0) {
    throw new RangeError(`Format durasi tidak valid: ${nilai}`);
  }
  return angkaMenit;
}

// 5. Closure + lexical scope: fungsi pabrik mengingat variabel biayaAdminSen dan prefixTenant
export function buatPenghitungTenant(
  prefixTenant: string,
  biayaAdminSen: number,
): (nominalSen: number) => { label: string; totalSen: number } {
  let nomorUrut = 0; // State tertutup (closed-over) di dalam lexical scope
  return (nominalSen: number) => {
    nomorUrut++;
    return {
      label: `${prefixTenant}#${nomorUrut}`,
      totalSen: nominalSen + biayaAdminSen,
    };
  };
}

// 6. Perbandingan 'this' pada method function biasa vs arrow callback
export interface AkunSalon {
  readonly namaTenant: string;
  ambilTagBiasa(this: AkunSalon): string;
  readonly ambilTagArrow: () => string;
}

export function buatAkunSalon(namaTenant: string): AkunSalon {
  const objek: AkunSalon = {
    namaTenant,
    ambilTagBiasa(this: AkunSalon): string {
      return `Tenant:${this.namaTenant}`;
    },
    ambilTagArrow: () => `ArrowTenant:${namaTenant}`,
  };
  return objek;
}

// 7. Rekursi pohon paket bertingkat dengan base case & maxDepth guard
export function hitungPaketRekursif(
  node: SimpulPaket,
  kedalaman = 0,
  maksKedalaman = 6,
): { totalSen: number; totalMenit: number } {
  if (kedalaman > maksKedalaman) {
    throw new RangeError(`Struktur paket melewati batas kedalaman ${maksKedalaman}.`);
  }
  let totalSen = node.tarifDasarSen;
  let totalMenit = node.durasiMenit;
  for (const anak of node.subPaket ?? []) {
    const sub = hitungPaketRekursif(anak, kedalaman + 1, maksKedalaman);
    totalSen += sub.totalSen;
    totalMenit += sub.totalMenit;
  }
  return { totalSen, totalMenit };
}
```

### Langkah 2 · Program CLI (`src/cli-paket.ts`) dan pengujian `node:test`

Buka `kode/src/cli-paket.ts`:

```typescript
// File: src/cli-paket.ts
import {
  buatAkunSalon,
  buatPenghitungTenant,
  formatLabelDurasi,
  formatRupiahSen,
  hitungPaketRekursif,
  hitungTotalBookingSen,
  jumlahkanTarifSen,
  type SimpulPaket,
} from "./fungsi-booking.ts";

function main(): void {
  console.log("=== Demo Method & Function · salon-melati-rekaan & studio-senja-rekaan ===");

  const sumRest = jumlahkanTarifSen(15_000_000, 7_500_000, 2_500_000);
  const tagihan = hitungTotalBookingSen(sumRest, 10, "Jadwal pagi prioritas");
  console.log(`Rest + Default -> ${formatRupiahSen(tagihan.totalSen)} (${tagihan.ringkasanCatatan})`);

  console.log(`Overload (95 mnt -> string): ${formatLabelDurasi(95)} | ("95m" -> number): ${formatLabelDurasi("95m")}`);

  const hitungMelati = buatPenghitungTenant("MLT", 500_000);
  const transaksi1 = hitungMelati(12_000_000);
  const transaksi2 = hitungMelati(15_000_000);
  console.log(`Closure -> ${transaksi1.label}=${formatRupiahSen(transaksi1.totalSen)}, ${transaksi2.label}=${formatRupiahSen(transaksi2.totalSen)}`);

  const akun = buatAkunSalon("studio-senja-rekaan");
  const lepasArrow = akun.ambilTagArrow;
  console.log(`Method terikat -> ${akun.ambilTagBiasa()} | Detached arrow -> ${lepasArrow()}`);

  const paketBridal: SimpulPaket = {
    nama: "Paket Bridal Lengkap",
    tarifDasarSen: 50_000_000,
    durasiMenit: 30,
    subPaket: [
      { nama: "Tata Rias", tarifDasarSen: 85_000_000, durasiMenit: 90 },
      {
        nama: "Sesi Studio Foto",
        tarifDasarSen: 40_000_000,
        durasiMenit: 60,
        subPaket: [{ nama: "Editing 20 Foto", tarifDasarSen: 25_000_000, durasiMenit: 30 }],
      },
    ],
  };
  const hasilPaket = hitungPaketRekursif(paketBridal);
  console.log(`Rekursi Paket -> Total ${formatRupiahSen(hasilPaket.totalSen)} (${hasilPaket.totalMenit} menit)`);
}

main();
```

Pastikan pula file unit test `kode/test/fungsi-booking.test.ts` menguji seluruh kontrak termasuk pembuktian error pada method biasa yang terlepas (`assert.throws(() => lepasBiasa(), TypeError)`):

```typescript
// File: test/fungsi-booking.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buatAkunSalon,
  buatPenghitungTenant,
  formatLabelDurasi,
  hitungPaketRekursif,
  hitungTotalBookingSen,
  jumlahkanTarifSen,
} from "../src/fungsi-booking.ts";

describe("Modul 04 · Function, overload, closure, this & rekursi", () => {
  it("mendukung rest parameter, default, dan optional parameter", () => {
    const sum = jumlahkanTarifSen(10_000_000, 5_000_000);
    assert.equal(sum, 15_000_000);
    assert.deepEqual(hitungTotalBookingSen(sum), {
      totalSen: 15_000_000,
      ringkasanCatatan: "Tanpa catatan",
    });
  });

  it("function overload mengetik hasil string atau number sesuai argumen", () => {
    const teks: string = formatLabelDurasi(135);
    const menit: number = formatLabelDurasi("135 menit");
    assert.equal(teks, "2j 15m");
    assert.equal(menit, 135);
  });

  it("closure menjaga nomorUrut terisolasi per instance pabrik fungsi", () => {
    const hitA = buatPenghitungTenant("A", 500_000);
    const hitB = buatPenghitungTenant("B", 200_000);
    assert.deepEqual(hitA(1_000_000), { label: "A#1", totalSen: 1_500_000 });
    assert.deepEqual(hitA(2_000_000), { label: "A#2", totalSen: 2_500_000 });
    assert.deepEqual(hitB(1_000_000), { label: "B#1", totalSen: 1_200_000 });
  });

  it("function biasa kehilangan 'this' saat dilepas sedangkan arrow tetap leksikal", () => {
    const akun = buatAkunSalon("salon-melati-rekaan");
    const lepasArrow = akun.ambilTagArrow;
    assert.equal(lepasArrow(), "ArrowTenant:salon-melati-rekaan");

    // Melepas method biasa (tanpa bind) memicu TypeError di strict mode saat membaca this.namaTenant
    const lepasBiasa = akun.ambilTagBiasa as unknown as () => string;
    assert.throws(() => lepasBiasa(), TypeError);
  });

  it("rekursi paket bertingkat menghitung total dan memblokir maxDepth", () => {
    const tree = {
      nama: "Utama",
      tarifDasarSen: 10_000_000,
      durasiMenit: 30,
      subPaket: [{ nama: "Sub", tarifDasarSen: 5_000_000, durasiMenit: 15 }],
    };
    assert.deepEqual(hitungPaketRekursif(tree), { totalSen: 15_000_000, totalMenit: 45 });
    assert.throws(() => hitungPaketRekursif(tree, 0, 0), RangeError);
  });
});
```

Pasang dependency, periksa tipe dengan TypeScript 7, lalu jalankan CLI dan test suite dari folder `kode/`:

```powershell
pnpm install
pnpm run typecheck
node .\src\cli-paket.ts
pnpm test
```

Output yang dihasilkan:

```text
=== Demo Method & Function · salon-melati-rekaan & studio-senja-rekaan ===
Rest + Default -> Rp 225.000 (Jadwal pagi prioritas)
Overload (95 mnt -> string): 1j 35m | ("95m" -> number): 95
Closure -> MLT#1=Rp 125.000, MLT#2=Rp 155.000
Method terikat -> Tenant:studio-senja-rekaan | Detached arrow -> ArrowTenant:studio-senja-rekaan
Rekursi Paket -> Total Rp 2.000.000 (210 menit)
```

Amati bagaimana state closure `nomorUrut` meningkat bersih dari `MLT#1` ke `MLT#2` di tiap pemanggilan `hitungMelati(...)`, fungsi lepas arrow tetap mengenali `"studio-senja-rekaan"`, dan pohon Paket Bridal Lengkap mengakumulasi seluruh komponen hingga total `Rp 2.000.000` (`210` menit). Anda juga dapat menelusuri hasil solusi `closure-dan-this.ts` (`solusi/latihan-3`) serta `paket-bertingkat.ts` (`solusi/latihan-4`) untuk melihat bagaimana pabrik closure mengisolasi penomoran tiket antar-tenant dan bagaimana batas `maksKedalaman` melempar `RangeError` (`exit code 2`) saat struktur sub-paket melampaui kedalaman yang diizinkan. Ketika menjalankan `pnpm run build`, periksa berkas hasil kompilasi di folder `dist/` guna memastikan seluruh overload signature TypeScript serta anotasi `this: AkunSalon` benar-benar hilang di JavaScript murni tanpa residu kode ekstra. Untuk menguji seluruh kode, build `dist/`, serta empat solusi latihan, jalankan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Perhatikan bagaimana kelima kasus uji di `test/fungsi-booking.test.ts` mengunci perilaku kontrak di atas: kasus pertama memastikan `hitungTotalBookingSen(sum)` menerapkan `diskonPersen = 0` dan fallback `"Tanpa catatan"`; kasus kedua memverifikasi bahwa overload signature menyempitkan hasil ke tipe `string` maupun `number` sesuai argumen; kasus ketiga membuktikan dua closure tenant (`A` dan `B`) memelihara nomor urut terisolasi tanpa saling menimpa; kasus keempat menuntut `TypeError` saat method biasa terlepas dari `this`; dan kasus kelima membuktikan proteksi batas kedalaman `RangeError` pada pohon paket rekursif.

---

## Konvensi & best practice production

Pada pengembangan codebase TypeScript dan aplikasi NestJS berskala tim, pegang panduan perancangan fungsi berikut:

- **Selalu tulis return type eksplisit pada seluruh exported function dan method service publik:** Jangan hanya mengandalkan inferensi tipe kembali karena perubahan kecil di dalam cabang `if` dapat diam-diam mengubah kontrak API untuk konsumen lain.
- **Prioritaskan parameter bertipe objek (`options`) ketika jumlah parameter melampaui tiga buah:** Pemanggilan `hitung({ tarifSen, diskonPersen, catatan })` jauh lebih kebal kesalahan urutan argumen dibanding `hitung(150000, 10, undefined, true)`.
- **Gunakan arrow function atau binding eksplisit saat mengirim method sebagai callback:** Dengan begitu `this` tidak pernah jatuh menjadi `undefined` ketika dipanggil secara asinkron oleh timer, queue worker, atau handler event.
- **Manfaatkan overload signature secukupnya saat tipe masukan menentukan tipe luaran secara tegas, dan hindari overload berlebihan bila union return atau tipe generik sudah jelas:** Jangan membuat lima baris overload yang rumit bila cukup dipecah menjadi dua fungsi bernama berbeda dan lebih deskriptif.
- **Selalu pasangkan guard `maksKedalaman` pada fungsi rekursif atas data eksternal atau bersarang dinamis:** Jangan pernah membiarkan input pengguna tidak terpercaya menentukan kedalaman pemanggilan fungsi secara bebas.
- **Isolasi efek samping di tepi batas arsitektur (functional core, imperative shell):** Biarkan fungsi kalkulasi bisnis seperti `hitungTotalBookingSen` dan `hitungPaketRekursif` beroperasi murni atas parameter masukan dan mengembalikan nilai baru tanpa memodifikasi objek global atau membaca jam sistem `new Date()` secara langsung di dalamnya. Ketika fungsi pembantu terbebas dari efek samping, Anda dapat memanggilnya di ratusan kasus test paralel maupun di dalam skrip migrasi CLI tanpa ketergantungan lingkungan apa pun.
- **Hindari mencampur rest parameter dengan callback opsional tanpa kejelasan kontrak:** Jika fungsi membutuhkan beberapa callback konfigurasi sekaligus data panjang tak tentu, pisahkan opsi callback menjadi parameter objek pertama baru ikuti dengan `...rest` di paling kanan.

---

## Kesalahan umum (anti-pattern)

### 1. Melepas method function biasa ke variabel atau callback tanpa `.bind()`

Menulis `const fn = layanan.format;` lalu mengirimkannya ke `setTimeout` atau `.map`:

```typescript
// Pseudo-code (salah — kehilangan konteks 'this' di strict mode!)
const handler = {
  prefix: "SLN",
  format() { return `${this.prefix}-01`; },
};
const detached = handler.format;
detached(); // TypeError: Cannot read properties of undefined (reading 'prefix')!
```

Perbaikannya adalah memanggilnya lewat arrow wrapper `() => handler.format()` atau mendefinisikan method terkait memakai arrow function bila memang sering dikirim sebagai callback lepas.

### 2. Mengandalkan variabel closure di dalam loop berdeklarasi `var` atau berbagi state closure antar-tenant

Membuat fungsi pabrik closure lalu menyimpannya di scope global singleton tanpa sengaja membuat seluruh tenant berbagi satu `nomorUrut`, atau mencampur deklarasi `var` di dalam loop yang mengakibatkan seluruh callback membaca nilai iterasi terakhir yang sama:

```typescript
// Pseudo-code (salah — variabel 'var i' berbagi satu binding scope yang sama untuk semua closure!)
const daftarAksi: Array<() => number> = [];
for (var i = 1; i <= 3; i++) {
  daftarAksi.push(() => i); // Seluruh fungsi mengembalikan angka 4 setelah loop usai!
}
```

Karena `var` bersifat function-scoped bukan block-scoped, ketiga fungsi panah tersebut mengikat tepat satu variabel `i` yang nilainya sudah menjadi `4` saat loop selesai. Solusinya adalah selalu memakai `let i` (atau `const item of daftar`) di dalam perulangan karena JavaScript/TypeScript menciptakan binding lexical environment baru di setiap iterasi blok, serta menginstansiasi closure factory `buatPenghitungTenant` terpisah bagi tiap konteks tenant yang membutuhkannya.

### 3. Menganggap signature implementasi overload dapat dipanggil secara langsung

Menuliskan dua overload spesifik `(a: string): number` dan `(a: number): string`, lalu di luar memanggil fungsi dengan argumen union `string | number`:

```typescript
// Pseudo-code (salah — signature implementasi (nilai: number | string) bersifat privat!)
const campuran: number | string = Math.random() > 0.5 ? 10 : "10m";
formatLabelDurasi(campuran); // Error TypeScript: No overload matches this call!
```

Pada aturan TypeScript, signature implementasi tidak terbuka untuk pemanggil luar; pemanggil harus menyempitkan tipe `campuran` dengan `typeof` lebih dulu atau penulis fungsi harus menambahkan overload ketiga bila skenario union memang didukung.

---

## Di dunia nyata

Pada pengembangan **salon-melati-rekaan** dan **studio-senja-rekaan** menggunakan **NestJS**, seluruh pola fungsi modul ini hadir di hampir setiap modul aplikasi:

- **Higher-order function & Custom Decorator/Pipe factory:** Ketika Anda menulis factory decorator NestJS atau wrapper middleware logging, Anda secara langsung memanfaatkan **closure** (`createTenantRateLimiter(maksMenit)`) untuk mengunci konfigurasi parameter khusus rute tersebut di dalam lexical environment. Kemampuan fungsi menerima sekaligus mengembalikan fungsi lain menjadi dasar penyusunan middleware dan pipe modular tanpa duplikasi boilerplate di seluruh controller.
- **Pure calculation helper di Service layer:** Fungsi seperti `hitungPaketRekursif` maupun formatter tarif sen dipisahkan ke utilitas murni ber-export lengkap dengan return type eksplisit, memudahkan tim menguji puluhan variasi harga melalui `node:test` atau Jest tanpa harus menyalakan database PostgreSQL maupun server HTTP NestJS. Ketika aturan komposisi paket berkembang menjadi paket bertingkat, penjaga `maksKedalaman` membatasi kedalaman pemrosesan agar kesalahan entri admin di dashboard studio tidak pernah menjatuhkan worker proses Node.js.
- **Konteks `this` di Class Provider & Event Handler:** Ketika mendaftarkan callback pada antrean BullMQ worker atau emitter event, membungkus pemanggilan service dengan arrow function `(job) => this.prosesJob(job)` menjamin properti ter-inject milik instance service tetap utuh sepanjang eksekusi asinkron. Di samping itu, memanfaatkan overload signature di fungsi utilitas format mata uang memungkinkan bagian UI maupun API konsumen selalu menerima tipe balik paling presisi (`string` atau `number`) tanpa kehilangan jaminan runtime type stripping Node.js 26. Perhatikan juga contoh nyata pada `solusi/latihan-3` (`closure-dan-this.ts`) dan `solusi/latihan-4` (`paket-bertingkat.ts`) di mana tes otomatis memverifikasi secara langsung baik isolasi counter tiket per tenant maupun proteksi `RangeError` kedalaman pohon paket bertingkat studio.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu uji dengan `tsc --noEmit` dan `node --test`, serta bandingkan pendekatan Anda dengan solusi di folder `solusi/`.

1. **[Dasar]** Buat modul `hitung-paket.ts` berisi fungsi `hitungBiayaPaketSen(tarifDasarSen, diskonPersen = 0, catatan?, ...biayaTambahanSen)` serta arrow function `formatRingkasSen`, lalu buktikan pemanggilan dengan default dan dengan dua biaya tambahan ekstra.
   - *Kriteria selesai:* `node .\hitung-paket.ts` mencetak `Total Paket (Include hair tonic): Rp 243.000`, dan test memverifikasi pemanggilan 1 argumen mengembalikan `keterangan: "Standar"`.
2. **[Menengah]** Buat modul `overload-format.ts` dengan dua overload signature untuk `konversiRupiahSen`: menerima `number` (sen) dan mengembalikan `string` (`"Rp 150.000"`), serta menerima `string` (`"Rp 150.000"`) dan mengembalikan `number` (`15_000_000` sen), lengkap dengan validasi non-negatif (`RangeError` / `TypeError`).
   - *Kriteria selesai:* `tsc --noEmit` menyimpulkan tipe hasil sebagai `string` untuk input angka dan `number` untuk input teks tanpa type assertion, dan seluruh test `node --test` lulus.
3. **[Menengah]** Buat modul `closure-dan-this.ts` berisi closure pabrik `buatKalkulatorDiskon(namaTenant, diskonPersen)` (state urutan tiket terpisah tiap tenant) serta objek `buatStudioAdapter(nama)` yang membuktikan `renderArrow` tetap bekerja saat dilepas sedangkan `renderMethodBiasa` melempar `TypeError` saat dipanggil tanpa konteks `this`.
   - *Kriteria selesai:* `melati` menghasilkan `MLT-1`, `MLT-2` sementara `senja` menghasilkan `SNJ-1` secara terpisah, dan unit test memverifikasi `assert.throws(..., TypeError)` atas method yang terlepas.
4. **[Tantangan]** Buat kalkulator rekursif `paket-bertingkat.ts` untuk paket bertingkat **studio-senja-rekaan** yang menghitung `{ totalSen, totalMenit, jumlahItem }` atas pohon `ItemPaketBertingkat`, menjaga batas `maksKedalaman` lewat guard (`RangeError` serta `exit code 2` di CLI bila terlampaui), serta tetap aman 100% terhadap mode native Node.js 26.
   - *Kriteria selesai:* `node .\src\paket-bertingkat.ts` mencetak `Item: 4`, `Durasi: 240 menit`, dan `Total : Rp 1.400.000`; memanggil CLI dengan argumen batas kedalaman `1` menghasilkan `exit code 2`.

---

## Ringkasan

- **Function declaration** mengalami hoisting penuh, sedangkan **function expression** dan **arrow function** mengikuti aturan Temporal Dead Zone milik `const`/`let`—plus arrow function selalu mengikat `this` secara leksikal.
- Gunakan tipe parameter dan tipe kembalian eksplisit, parameter **default**, **optional** (`?`), serta **rest** (`...`) yang berujung paling kanan agar kontrak fungsi jelas.
- **Function overload signature** di TypeScript memberi tipe balik presisi di waktu kompilasi sekaligus terhapus 100% saat type stripping oleh Node.js 26.
- **Closure** menjaga variabel lexical scope tetap hidup secara terisolasi per instansiasi fungsi pabrik, sementara pembungkusan arrow function mencegah hilangnya `this` saat method dikirim sebagai callback.
- Selalu lengkapi fungsi **rekursi** dengan **base case** serta guard batas **kedalaman maksimum (`maxDepth`)** untuk mencegah `RangeError: Maximum call stack size exceeded`.

---

## Referensi resmi

- [TypeScript Handbook — More on Functions (Overloads, Rest, `this`)](https://www.typescriptlang.org/docs/handbook/2/functions.html)
- [MDN Web Docs — Closures & Lexical Scoping](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures)
- [MDN Web Docs — Arrow function expressions & `this`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Functions/Arrow_functions)
- [Node.js v26 Documentation — TypeScript Support](https://nodejs.org/docs/latest/api/typescript.html)

---

← [03 · Control flow](../03-control-flow/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [05 · Collections & struktur data](../05-collections-dan-struktur-data/README.md) →
