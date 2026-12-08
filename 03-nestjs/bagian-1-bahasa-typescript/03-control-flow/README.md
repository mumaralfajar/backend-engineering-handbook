<!-- status:draft -->

# Modul 03 · Control flow

**Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±3 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis percabangan `if`/`else` dan operator ternary (`?:`) dengan pemeriksaan tipe ketat tanpa terjebak evaluasi implisit.
2. Mengidentifikasi seluruh delapan nilai **falsy** dan perilaku **truthy** di JavaScript/TypeScript—khususnya mengapa pemeriksaan `if (!dpSen)` menciptakan bug berbahaya pada angka `0` maupun array kosong `[]`.
3. Membangun cabang `switch` yang **exhaustive** atas string literal union memakai helper bertipe kembali `never`, sekaligus selalu menyertakan `break;` atau `return` di tiap `case`.
4. Memilih jenis perulangan yang tepat: `for` berindeks, `for...of` (untuk array/iterable), `while`/`do-while` berbatas aman, dan memahami mengapa `for...in` merupakan anti-pattern pada array serta kapan ia dipakai secara aman dengan `Object.hasOwn`.
5. Mengatur lompatan iterasi menggunakan `break` dan `continue`, serta menyusun **guard clause** bertipe pengembalian discriminated union untuk menjaga kebersihan alur service TypeScript dan NestJS.

---

## Konsep

Ketika sistem booking **salon-melati-rekaan** dan **studio-senja-rekaan** menyusun jadwal shift studio foto harian, menghitung biaya administrasi metode bayar QRIS vs Virtual Account, dan menyaring pengajuan reservasi baru yang datang dari HTTP request, kode Anda terus-menerus memilih jalur eksekusi dan mengulang pengolahan daftar slot. Di atas kertas, sintaks `if`, `switch`, dan `for` pada TypeScript tampak identik dengan C# maupun Java. Namun, di balik layar TypeScript berjalan di atas runtime **JavaScript** (mesin V8 Node.js)—yang membawa dua keunikan paling terkenal sumber bug produksi: aturan **truthy/falsy** pada percabangan serta perbedaan perilaku **`for...of` vs `for...in`** pada perulangan.

Memahami perilaku asli JavaScript tersebut sekaligus memanfaatkan sistem tipe TypeScript 7 (seperti pengecekan `never` exhaustiveness dan discriminated union) membuat alur control flow aplikasi NestJS Anda kelak kokoh sejak tahap type checking maupun saat dieksekusi di Node.js 26.

### Percabangan `if`/`else`, ternary (`?:`), dan aturan truthy vs falsy

Di C# dan Java, menulis `if (angka)` atau `if (namaTenant)` adalah error kompilasi karena kondisi harus bertipe boolean murni. Di JavaScript dan TypeScript, ekspresi **apa pun** dapat diletakkan di dalam `if (...)`—dan runtime V8 melakukan konversi implisit menjadi boolean menurut aturan **truthy dan falsy**.

Dari tak terhingga nilai di JavaScript, hanya tepat **delapan nilai** berikut yang dievaluasi sebagai **falsy** (dianggap salah dalam `if`, `while`, maupun operator `!`):

| Delapan nilai falsy di JS/TS | Keterangan & skenario kemunculan di backend |
|---|---|
| `false` | Nilai boolean salah murni |
| `0` dan `-0` | **Bahaya utama!** Angka nol sah (misalnya diskon `0%`, DP `0`, selisih menit `0`) |
| `0n` | `bigint` bernilai nol (misalnya total akumulasi sen belum ada transaksi) |
| `""` | String kosong (teks form tidak diisi pengguna) |
| `null` | Nilai nihil eksplisit (misalnya kolom nullable PostgreSQL) |
| `undefined` | Properti atau parameter opsional tidak dikirim client |
| `NaN` | Hasil operasi angka gagal (misalnya `Number("abc")`) |

**Seluruh nilai selain delapan item di atas adalah truthy (benar)!** Perhatikan dua kejutan besar yang kerap menipu developer baru JavaScript/TypeScript:

1. **Angka `0` dianggap salah oleh `if (!nilai)`:** Misalkan API booking memperbolehkan promo tanpa uang muka (`dpSen = 0`). Jika Anda menulis guard `if (!dpSen) return "DITOLAK: DP wajib";`, angka `0` dianggap falsy oleh JavaScript sehingga promo tanpa DP langsung tertolak! Begitu pula jika `tambahanMenit = 0`, `if (tambahanMenit)` bernilai `false`. **Solusi mutlak di backend:** jangan pernah mengandalkan truthiness untuk angka maupun boolean; selalu tulis perbandingan eksplisit seperti `dpSen < 0`, `nilai === undefined`, atau `nilai !== null`.
2. **Array kosong `[]` dan objek kosong `{}` tetap truthy:** Kebalikan dari Python di mana list kosong dianggap salah, di JavaScript `Boolean([])` bernilai **`true`** dan `Boolean({})` juga bernilai **`true`**! Menulis `if (antrean)` untuk memeriksa apakah antrean punya isi selalu memasuki blok `if` bahkan saat `antrean` sama sekali tidak berisi elemen (`[]`). Untuk memeriksa isi array, selalu tulis `antrean.length === 0`; untuk memeriksa string terisi bukan cuma spasi, tulis `tenantSlug.trim() === ""`.

Adapun operator **ternary** (`tarifSen >= 20_000_000 ? 0 : 400_000`) bekerja sama persis dengan C# dan Java: ringkas untuk dua kemungkinan nilai pendek dalam satu baris assignment atau return, namun hindari menumpuk beberapa ternary berantai di dalam satu ekspresi. Waspadai pula penyalahgunaan operator logika **`&&` dan `||` sebagai pengganti `if`** untuk menjalankan efek samping seperti `isValid && simpanKeDatabase();`—pola tersebut merusak keterbacaan alur kontrol dan membingungkan type checker ketika nilai ekspresi kiri ternyata angka `0` yang bernilai falsy. Gunakan `if` sebagai pernyataan alur kontrol, sementara `&&` / `||` khusus untuk ekspresi logika boolean.

> [!WARNING]
> **Jebakan:** menguji parameter angka atau array dengan sintaks singkat `if (!durasi)` atau `if (daftarSlot)` di TypeScript meloloskan array kosong `[]` sebagai valid dan menolak angka `0` sebagai kosong. Selalu periksa eksplisit (`durasi <= 0`, `nilai !== undefined`, `daftarSlot.length > 0`).

### `switch` dan exhaustiveness check dengan tipe `never`

Berbeda dari C# modern maupun Java 25 yang sudah memiliki `switch` expression berpanah `->`, sintaks **`switch` di TypeScript / JavaScript masih mengikuti model statement klasik** berpembatas titik dua `:` dan **`break;`** (atau `return`). Jika Anda lupa menulis `break;` atau `return` pada akhir sebuah cabang `case`, eksekusi tetap jatuh (fall-through) mengeksekusi cabang di bawahnya—untungnya opsi compiler atau linter strict TypeScript membantu memperingatkan fall-through tidak disengaja.

Lalu bagaimana TypeScript menjamin bahwa `switch` Anda menangani **seluruh** kemungkinan nilai seperti pada C# dan Java modern? Jawabannya terletak pada kombinasi **string literal union** (`export type MetodeBayar = "QRIS" | "VIRTUAL_ACCOUNT" | "TUNAI";`) dan fungsi helper bertipe **`never`** di cabang `default`:

- Pada tiap `case`, TypeScript secara otomatis melakukan **narrowing** tipe: setelah `"QRIS"`, `"VIRTUAL_ACCOUNT"`, dan `"TUNAI"` seluruhnya di-`return`, di cabang `default:` tipe variabel `metode` menyusut tinggal **`never`**.
- Ketika Anda memanggil `return assertMetodeMustahil(metode);` (yang menerima parameter `nilai: never`), compiler `tsc --noEmit` langsung memeriksa keterpenuhan (**exhaustiveness**).
- Jika bulan depan produk menambahkan `"DEBIT_EDC"` ke union `MetodeBayar` dan Anda lupa menambah `case "DEBIT_EDC":` pada fungsi `hitungBiayaAdminSen`, proses typecheck CI langsung gagal dengan pesan `Argument of type '"DEBIT_EDC"' is not assignable to parameter of type 'never'`, menyelamatkan aplikasi dari error runtime yang baru ketahuan di hari gajian!

> [!IMPORTANT]
> **Di production:** seluruh `switch` yang mengolah string literal union (kode metode bayar, status booking, tipe paket studio) wajib memanggil helper `never` pada cabang `default`. Dengan cara ini, kompilator TypeScript langsung mencegah bug lupa menangani varian status baru di mana pun varian tersebut dipakai.

### Perulangan: `for`, `for...of` vs `for...in`, `while`, dan `do-while`

Memilih loop yang keliru di TypeScript tidak sekadar soal gaya, melainkan menyangkut kebenaran tipe dan urutan data:

| Jenis loop | Kapan dipakai | Perilaku kunci & catatan TypeScript |
|---|---|---|
| **`for...of`** | Iterasi elemen array, `Set`, `Map`, atau string secara berurutan | **Pilihan utama untuk array!** Langsung memberi nilai elemen bertipe penuh (`const slot of antrean`) serta mendukung `break` dan `continue` |
| **`for` klasik** | Membutuhkan nomor indeks `i` eksplisit (`for (let i = 0; i < list.length; i++)`) | Tepat saat mencetak nomor urut `1, 2, 3` atau mengakses dua posisi tetangga `arr[i]` dan `arr[i + 1]` |
| **`for...in`** | Membaca kunci string properti milik sebuah **object** (`Record<string, string>`) | **Jangan pernah dipakai pada array!** Mengiterasi nama properti (indeks string `"0"`, `"1"`, plus properti prototipe yang enumerable); wajib dijaga `Object.hasOwn(meta, kunci)` |
| **`while` / `do-while`** | Loop berdasar sisa kapasitas/percobaan dinamis (retry notifikasi, pembagi blok jam) | `while` bisa berjalan 0 kali, `do-while` minimal 1 kali; wajib memiliki batas maksimum iterasi agar bebas infinite loop |

Mengapa **`for...in` pada array disebut anti-pattern klasik di JavaScript/TypeScript**? Pertama, variabel loop `for (const idx in daftarSlot)` mengembalikan `idx` bertipe **`string`** (`"0"`, `"1"`, bukan angka!), sehingga `idx + 1` menghasilkan teks `"01"` alih-alih `1`. Kedua, `for...in` ikut melintasi properti tambahan apa pun yang kebetulan menempel pada array maupun rantai prototipenya, serta tidak menjamin urutan numerik di seluruh runtime non-indeks. Gunakan **`for...of`** untuk array setiap saat (yang hanya melintasi elemen berurutan via iterator resmi), dan pakai `for...in` yang dijaga `Object.hasOwn(meta, kunci)` **khusus** saat Anda perlu mengiterasi pasangan kunci-nilai metadata di dalam plain object (atau lebih bersih lagi, `Object.entries(meta)` bersama `for...of`). Sama halnya untuk koleksi modern seperti `Map` dan `Set`, `for...of` memungkinkan destrukturisasi langsung seperti `for (const [idSlot, status] of petaSlot)` dengan tipe statis penuh.

Sama seperti di C# dan Java, **`continue`** melewatkan item antrean yang dibatalkan (`slot.dibatalkan`) tanpa menghentikan antrean, sedangkan **`break`** menyetop pemrosesan seketika begitu alokasi durasi berikutnya melampaui batas shift `180` menit. JavaScript dan TypeScript memang mengenal `break label:` seperti Java untuk keluar dari dua tingkat loop sekaligus, tetapi di kode TypeScript modern hal itu jauh lebih jarang dipakai karena memecah pencarian matriks ke fungsi pembantu tersendiri lalu langsung memanggil `return hasil;` lebih selaras dengan gaya modular.

### Guard clause dan discriminated union

Pola **guard clause** (menolak kasus cacat paling atas dengan `return` lebih awal) bersinergi sangat kuat dengan fitur terbaik TypeScript bernama **discriminated union**:

```mermaid
flowchart TD
    IN["validasiBookingMasuk(tenantSlug, durasiMenit, dpSen)"] --> G1{"tenantSlug kosong / undefined?"}
    G1 -- Ya --> R1["return disetujui: false (wajib diisi)"]
    G1 -- Tidak --> G2{"durasi bukan integer 1..480?"}
    G2 -- Ya --> R2["return disetujui: false (durasi salah)"]
    G2 -- Tidak --> G3{"dpSen < 0 atau bukan safe int?"}
    G3 -- Ya --> R3["return disetujui: false (DP negatif)\nCatatan: DP == 0 tetap LOLOS!"]
    G3 -- Tidak --> OK["return disetujui: true, alasan: DISETUJUI"]
```

Dengan menuliskan setiap syarat penolakan sebagai guard clause datar di awal fungsi, kondisi validasi seperti `dpSen === 0` tetap lulus sementara nilai negatif atau di luar rentang langsung tersingkir rapi tanpa piramida `if` bersarang empat lapis. Perhatikan pula kekuatan **control-flow narrowing** milik TypeScript pada discriminated union seperti `KeputusanSlot` di Latihan 3 (`{ diterima: true; kode: "OK" } | { diterima: false; alasan: string }`): begitu Anda menulis guard `if (!hasil.diterima) { return hasil.alasan; }`, compiler otomatis mengetahui bahwa di baris tepat setelah blok `if` tersebut satu-satunya varian tersisa adalah `{ diterima: true; kode: "OK" }`, sehingga seluruh properti payload sukses dapat diakses secara aman tanpa perlu operator paksa `!` maupun type assertion `as`.

> [!NOTE]
> **Yang baru di versi berikutnya:** TypeScript 7 (`tsc`) berjalan sangat cepat memeriksa ratusan berkas sekaligus sambil mempertahankan kompatibilitas penuh dengan eksekusi native Node.js 26 (`node .\file.ts`). Menulis union string literal (`"QRIS" | "TUNAI"`) yang dipadukan dengan `switch` exhaustive + `never` bersifat 100% erasable (tidak menghasilkan kode JS tambahan saat runtime) dan menjadi standar resmi modul TypeScript murni maupun library NestJS modern.

---

## Praktik

Pada praktik modul ini, kita membangun mesin pengatur jadwal shift dan validasi aturan booking untuk **studio-senja-rekaan** menggunakan tipe yang kompatibel murni dengan mode `erasableSyntaxOnly` TypeScript 7 dan native runner Node.js 26.

### Langkah 1 · Logika control flow teruji di `src/aturan-booking.ts`

Pastikan isi berkas `kode/src/aturan-booking.ts` sama persis seperti berikut:

```typescript
// File: src/aturan-booking.ts
// Mendemonstrasikan if/else & ternary, switch exhaustive dengan never,
// bahaya truthy/falsy pada angka 0, for...of vs for...in, while, do-while, break, continue, dan guard clause.

export type MetodeBayar = "QRIS" | "VIRTUAL_ACCOUNT" | "TUNAI";

export interface SlotAntrean {
  readonly idSlot: string;
  readonly layanan: string;
  readonly durasiMenit: number;
  readonly tarifSen: number;
  readonly dibatalkan: boolean;
}

export interface HasilValidasiBooking {
  readonly disetujui: boolean;
  readonly alasan: string;
}

function assertMetodeMustahil(metode: never): never {
  throw new TypeError(`Metode pembayaran tidak didukung: ${String(metode)}`);
}

// 1. Guard clause: menolak kondisi invalid sejak baris atas alih-alih bersarang if dalam if
export function validasiBookingMasuk(
  tenantSlug: string | undefined,
  durasiMenit: number,
  dpSen: number,
): HasilValidasiBooking {
  if (tenantSlug === undefined || tenantSlug.trim() === "") {
    return { disetujui: false, alasan: "DITOLAK: slug tenant wajib diisi." };
  }
  if (!Number.isSafeInteger(durasiMenit) || durasiMenit <= 0 || durasiMenit > 480) {
    return { disetujui: false, alasan: "DITOLAK: durasi slot wajib 1..480 menit." };
  }
  // Wajib pakai cek eksplisit >= 0, bukan !dpSen karena 0 bersifat falsy di JavaScript!
  if (!Number.isSafeInteger(dpSen) || dpSen < 0) {
    return { disetujui: false, alasan: "DITOLAK: nominal DP tidak boleh negatif." };
  }

  return { disetujui: true, alasan: "DISETUJUI" };
}

// 2. Exhaustive switch pada string literal union + helper never + ternary
export function hitungBiayaAdminSen(metode: MetodeBayar, tarifSen: number): number {
  switch (metode) {
    case "QRIS":
      return Math.trunc((tarifSen * 7) / 1000); // 0.7% biaya MDR QRIS
    case "VIRTUAL_ACCOUNT":
      return tarifSen >= 20_000_000 ? 0 : 400_000; // ternary: gratis admin VA untuk >= Rp 200rb
    case "TUNAI":
      return 0;
    default:
      return assertMetodeMustahil(metode);
  }
}

// 3. for...of dengan continue (skip batal) & break (berhenti saat kuota menit studio habis)
export function susunJadwalShift(
  antrean: readonly SlotAntrean[],
  kapasitasShiftMenit: number,
): { terpilih: SlotAntrean[]; dilewati: string[]; terhentiDi?: string; totalMenit: number } {
  const terpilih: SlotAntrean[] = [];
  const dilewati: string[] = [];
  let terhentiDi: string | undefined;
  let totalMenit = 0;

  for (const slot of antrean) {
    if (slot.dibatalkan) {
      dilewati.push(slot.idSlot);
      continue;
    }
    if (totalMenit + slot.durasiMenit > kapasitasShiftMenit) {
      terhentiDi = slot.idSlot;
      break;
    }
    totalMenit += slot.durasiMenit;
    terpilih.push(slot);
  }

  return { terpilih, dilewati, terhentiDi, totalMenit };
}

// 4. Menghitung ringkasan indeks label memakai for klasik dan batas retry memakai while / do-while
export function hitungRetryKonfirmasi(suksesPadaPercobaanKe: number): number {
  let percobaan = 0;
  const maksRetry = 3;
  let berhasil = false;

  do {
    percobaan++;
    if (percobaan === suksesPadaPercobaanKe) {
      berhasil = true;
    }
  } while (!berhasil && percobaan < maksRetry);

  return percobaan;
}

// Contoh pembeda for...of vs for...in untuk metadata object (bukan untuk iterasi array)
export function daftarLabelMetadata(meta: Readonly<Record<string, string>>): string[] {
  const hasil: string[] = [];
  for (const kunci in meta) {
    if (Object.hasOwn(meta, kunci)) {
      hasil.push(`${kunci}=${meta[kunci]}`);
    }
  }
  return hasil;
}
```

### Langkah 2 · Program CLI `src/cli-jadwal.ts` dan test suite `test/aturan-booking.test.ts`

Berkas `kode/src/cli-jadwal.ts` mengikat fungsi bisnis di atas bersama parsing argumen dan pelaporan ringkasan shift studio:

```typescript
// File: src/cli-jadwal.ts
// Program CLI untuk studio-senja-rekaan yang memproses antrean slot,
// menghitung biaya admin metode bayar, dan menampilkan ringkasan shift.

import {
  daftarLabelMetadata,
  hitungBiayaAdminSen,
  hitungRetryKonfirmasi,
  susunJadwalShift,
  validasiBookingMasuk,
  type MetodeBayar,
  type SlotAntrean,
} from "./aturan-booking.ts";

function main(): void {
  const metodeInput = (process.argv[2] ?? "QRIS").trim().toUpperCase();
  let metode: MetodeBayar;
  switch (metodeInput) {
    case "QRIS":
    case "VIRTUAL_ACCOUNT":
    case "TUNAI":
      metode = metodeInput;
      break;
    default:
      throw new TypeError(`Metode bayar tidak dikenal: ${metodeInput}`);
  }

  const cek = validasiBookingMasuk("studio-senja-rekaan", 90, 0); // DP 0 harus sah!
  if (!cek.disetujui) {
    throw new RangeError(cek.alasan);
  }

  const antrean: SlotAntrean[] = [
    { idSlot: "SLT-01", layanan: "Foto Katalog 1 Jam", durasiMenit: 60, tarifSen: 25_000_000, dibatalkan: false },
    { idSlot: "SLT-02", layanan: "Video Reels Produk", durasiMenit: 45, tarifSen: 18_000_000, dibatalkan: true },
    { idSlot: "SLT-03", layanan: "Potret Tim 90 Menit", durasiMenit: 90, tarifSen: 35_000_000, dibatalkan: false },
    { idSlot: "SLT-04", layanan: "Sewa Lighting Full", durasiMenit: 120, tarifSen: 50_000_000, dibatalkan: false },
  ];

  const rencana = susunJadwalShift(antrean, 180);
  const labelShift = rencana.totalMenit >= 150 ? "SHIFT_PADAT" : "SHIFT_LONGGAR";
  const retry = hitungRetryKonfirmasi(2);
  const catatanMeta = daftarLabelMetadata({ tenant: "studio-senja-rekaan", kota: "Jakarta" });

  console.log(`=== Rencana Shift Studio · ${catatanMeta.join(" | ")} ===`);
  for (let i = 0; i < rencana.terpilih.length; i++) {
    const s = rencana.terpilih[i];
    const admin = hitungBiayaAdminSen(metode, s.tarifSen);
    const totalRp = Math.trunc((s.tarifSen + admin) / 100).toLocaleString("id-ID");
    console.log(`${i + 1}. [TERIMA] ${s.idSlot} (${s.durasiMenit} mnt) -> Rp ${totalRp}`);
  }
  console.log(`Dilewati (continue): ${rencana.dilewati.join(", ") || "-"}`);
  console.log(`Terhenti (break)   : ${rencana.terhentiDi ?? "-"}`);
  console.log(`Total Terpakai     : ${rencana.totalMenit} menit (${labelShift}) | Retry notif: ${retry}x`);
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
```

Lengkapi pengujian pada `kode/test/aturan-booking.test.ts` yang memverifikasi guard clause untuk angka `0`, exhaustiveness `switch`, `for...of` (`continue` + `break`), `do-while` retry, serta `for...in` metadata:

```typescript
// File: test/aturan-booking.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  daftarLabelMetadata,
  hitungBiayaAdminSen,
  hitungRetryKonfirmasi,
  susunJadwalShift,
  validasiBookingMasuk,
  type SlotAntrean,
} from "../src/aturan-booking.ts";

describe("Modul 03 · Control flow TypeScript", () => {
  it("guard clause menerima DP 0 (bukan dianggap falsy)", () => {
    assert.deepEqual(validasiBookingMasuk("salon-melati-rekaan", 60, 0), {
      disetujui: true,
      alasan: "DISETUJUI",
    });
    assert.equal(validasiBookingMasuk("", 60, 0).disetujui, false);
    assert.equal(validasiBookingMasuk("salon-melati-rekaan", 0, 0).disetujui, false);
  });

  it("switch exhaustive menghitung admin QRIS, VA (ternary), dan TUNAI", () => {
    assert.equal(hitungBiayaAdminSen("QRIS", 10_000_000), 70_000);
    assert.equal(hitungBiayaAdminSen("VIRTUAL_ACCOUNT", 15_000_000), 400_000);
    assert.equal(hitungBiayaAdminSen("VIRTUAL_ACCOUNT", 25_000_000), 0);
    assert.equal(hitungBiayaAdminSen("TUNAI", 10_000_000), 0);
  });

  it("for...of + continue + break menyusun jadwal shift hingga batas kapasitas", () => {
    const antrean: SlotAntrean[] = [
      { idSlot: "S1", layanan: "A", durasiMenit: 60, tarifSen: 100_000, dibatalkan: false },
      { idSlot: "S2", layanan: "B", durasiMenit: 45, tarifSen: 100_000, dibatalkan: true },
      { idSlot: "S3", layanan: "C", durasiMenit: 90, tarifSen: 100_000, dibatalkan: false },
      { idSlot: "S4", layanan: "D", durasiMenit: 60, tarifSen: 100_000, dibatalkan: false },
    ];
    const hasil = susunJadwalShift(antrean, 180);
    assert.equal(hasil.terpilih.length, 2);
    assert.deepEqual(hasil.dilewati, ["S2"]);
    assert.equal(hasil.terhentiDi, "S4");
    assert.equal(hasil.totalMenit, 150);
  });

  it("do-while retry & for...in metadata berfungsi sesuai kontrak", () => {
    assert.equal(hitungRetryKonfirmasi(2), 2);
    assert.equal(hitungRetryKonfirmasi(99), 3);
    assert.deepEqual(daftarLabelMetadata({ a: "1", b: "2" }), ["a=1", "b=2"]);
  });
});
```

Pasang dependency, cek tipe dengan `tsc --noEmit`, lalu jalankan CLI dan test suite dari folder `kode/`:

```powershell
pnpm install
pnpm run typecheck
node .\src\cli-jadwal.ts QRIS
pnpm test
```

Output dari `cli-jadwal.ts` menunjukkan jadwal shift `150` menit yang melewati `SLT-02` (`continue`) dan berhenti di `SLT-04` (`break`):

```text
=== Rencana Shift Studio · tenant=studio-senja-rekaan | kota=Jakarta ===
1. [TERIMA] SLT-01 (60 mnt) -> Rp 251.750
2. [TERIMA] SLT-03 (90 mnt) -> Rp 352.450
Dilewati (continue): SLT-02
Terhenti (break)   : SLT-04
Total Terpakai     : 150 menit (SHIFT_PADAT) | Retry notif: 2x
```

Perhatikan bagaimana fungsi `susunJadwalShift` menjaga durasi `150` menit tetap di bawah pagu `180` menit (`SLT-01` 60 menit + `SLT-03` 90 menit = 150 menit; `SLT-04` 120 menit tidak dimuat karena `150 + 120 > 180`), sementara `validasiBookingMasuk("studio-senja-rekaan", 90, 0)` meloloskan DP `0` dengan bersih. Anda juga bisa membangun bundel kompilasi JavaScript via `pnpm run build` dan menjalankan hasil JS dari folder `dist/` (`node .\dist\cli-jadwal.js VIRTUAL_ACCOUNT`) untuk memverifikasi perilaku mode non-native. Untuk memvalidasi sekaligus seluruh `kode/`, build ke `dist/`, eksekusi TypeScript native, unit test, serta semua 4 latihan di `solusi/`, jalankan:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

---

## Konvensi & best practice production

Pada pengembangan codebase NestJS dan layanan Node.js/TypeScript berskala produksi, pegang erat kebiasaan berikut:

- **Larang `if (!variabel)` pada nilai angka maupun array/objek:** Selalu periksa eksplisit (`variabel === undefined`, `variabel === null`, `variabel < 0`, `array.length === 0`) supaya angka `0` yang valid dan array kosong `[]` tidak pernah salah dievaluasi. Menulis perbandingan eksplisit juga membuat intent kontrak API langsung terbaca oleh developer lain saat code review tanpa perlu menebak apakah nilai nol dianggap tidak ada atau tidak.
- **Selalu sertakan `assertNever(nilai)` pada cabang `default:` di `switch` union:** Ini mengubah potensi bug tersembunyi di production menjadi kesalahan kompilasi yang gagal di lokal sebelum commit dibuat, khususnya saat domain menambahkan metode pembayaran baru atau status transaksi baru.
- **Gunakan `for...of` untuk semua array dan iterable, serta `Object.entries()` atau `Object.hasOwn()` bila perlu membaca kunci object:** Jangan pernah meletakkan `for...in` pada array atau list data bisnis. Ketika membutuhkan nomor urut sekaligus nilai elemen dalam satu loop, pakai `for (const [indeks, item] of antrean.entries())` atau `for` klasik alih-alih `for...in`.
- **Pertahankan struktur guard clause dengan early return:** Fungsi domain harus terasa linier dan rata (indentasi maksimal 1–2 tingkat), memudahkan developer memahami prasyarat sebelum menyentuh transaksi database maupun memanggil layanan eksternal.
- **Pasang batas atas iterasi di setiap loop `while`:** Baik saat melakukan pagination berurutan, retry mekanisme webhook, maupun membagi blok slot jadwal, tetapkan batas pengaman konstanta (`maksSesi`, `maksRetry`) agar worker Node.js tidak pernah memblokir event loop secara tak terbatas.
- **Hindari `break` dan `continue` di dalam blok `try/finally` yang memutus pembersihan:** Saat bekerja dengan resource I/O atau file stream di dalam loop, pastikan pelepasan handle tetap berada di blok `finally` karena `continue` maupun `break` tetap akan mengeksekusi blok `finally` sebelum berpindah ke iterasi berikutnya.

---

## Kesalahan umum (anti-pattern)

### 1. Memeriksa angka opsional `0` atau array kosong memakai pengecekan truthy/falsy

Developer menggunakan pintasan `if (!nilai)` untuk menguji apakah pengguna mengisi DP atau biaya tambahan:

```typescript
// Pseudo-code (salah — angka 0 dianggap salah, sedangkan array [] dianggap benar!)
function validasiPromo(dpSen: number, daftarSlot: string[]): boolean {
  if (!dpSen) return false;       // Bug: promo bebas DP (0) selalu ditolak!
  if (daftarSlot) return true;    // Bug: array kosong [] tetap bernilai truthy (true)!
  return false;
}
```

Aturan JavaScript menyebabkan DP `0` selalu dianggap gagal dan `[]` selalu dianggap terisi. Perbaikannya adalah menguji batas numerik (`dpSen < 0`) dan panjang array (`daftarSlot.length > 0`) secara eksplisit.

### 2. Memakai `for...in` untuk melakukan iterasi elemen array

Menggunakan `for...in` atas array karena terbiasa melihat `in` pada bahasa lain seperti Python:

```typescript
// Pseudo-code (salah — variabel idx bertipe string "0", "1" dan rentan properti tambahan!)
const durasi = [30, 60];
let total = 0;
for (const idx in durasi) {
  total += idx + 1; // Menghasilkan "0011" dalam konteks penggabungan, bukan angka!
}
```

`for...in` menelusuri nama properti object sebagai string dan ikut menyertakan properti enumerabel non-indeks bila ada yang menempel pada prototipe array. Perbaikannya adalah selalu menulis `for (const menit of durasi)`.

### 3. Meninggalkan `switch` union tanpa cabang `default` penjaga `never`

Menulis `switch` hanya dengan `case` yang dikenal saat ini tanpa cabang `default` pemanggil helper `never`:

```typescript
// Pseudo-code (salah — tidak ada compiler error bila union ditambah dan fungsi bukan return type wajib!)
function jalankanAksi(status: "BARU" | "LUNAS" | "BATAL") {
  switch (status) {
    case "BARU":
      return "Tunggu pembayaran";
    case "LUNAS":
      return "Siapkan layanan";
    // "BATAL" lupa ditangani dan fungsi tidak punya return eksplisit -> mengembalikan undefined!
  }
}
```

Akibatnya, tipe kembalian fungsi diam-diam melebar menjadi `string | undefined`, dan kasus `"BATAL"` melewati blok `switch` tanpa pesan apa pun. Tambahkan tipe kembalian eksplisit `: string` serta `default: return assertMustahil(status);`.

---

## Di dunia nyata

Pada aplikasi **salon-melati-rekaan** dan **studio-senja-rekaan** berbasis **NestJS** di Bagian II hingga akhir kurikula, control flow modul ini menjadi inti dari setiap service, guard, dan scheduler:

- **Guard NestJS (`CanActivate`) dan Domain Validation Service:** Sebelum request mencapai query Prisma, serangkaian guard clause memvalidasi header tenant, otorisasi peran staf, dan rentang jam slot booking; jika gagal, langsung melempar exception HTTP NestJS (`BadRequestException` atau `ConflictException`) tanpa membuka transaksi database. Memastikan pemeriksaan angka memakai perbandingan eksplisit (`>= 0`, `!== undefined`) menjaga layanan promo tanpa DP (`0` Rupiah) tetap berfungsi normal.
- **Exhaustive `switch` vs Lookup Object `Record<K, V>`:** Ketika setiap varian `MetodeBayar` atau status booking membutuhkan rumus perhitungan maupun alur cabang berbeda, `switch` yang dijaga fungsi `never` merupakan standar terbaik karena memaksa compiler memeriksa setiap varian baru di seluruh codebase. Sebaliknya, apabila tiap kunci sekadar memetakan satu konstanta tarif statis atau pesan label tetap, peta bertipe `Record<MetodeBayar, number>` memberi pengecekan kelengkapan yang sama dengan sintaks deklaratif lebih ringkas—dan saat mengiterasi pasangan kunci-nilainya, gunakan `for (const [kunci, nilai] of Object.entries(peta))` atau koleksi `Map` alih-alih `for...in` yang rawan terhadap properti warisan prototipe.
- **Scheduler pembagi slot kalender (`for...of` + bounded `while`):** Mesin pencarian slot kosong berurutan menelusuri jadwal terpesan lewat `for...of`, melewati slot yang sudah dibatalkan (`continue`), dan melangkahi blok waktu terisi sampai batas jam buka studio terpenuhi (`while` berbatas konstanta aman) agar event loop tunggal Node.js tidak pernah terjebak iterasi tanpa ujung akibat data jadwal korup di database.
- **Test unit otomatis atas setiap cabang control flow:** Pada `kode/test/aturan-booking.test.ts`, perhatikan bagaimana keempat suite test dirancang khusus menguji jalur batas dan jalur kegagalan: menguji DP bernilai `0`, menguji tiga cabang metode bayar (`QRIS`, VA di bawah vs di atas Rp 200.000, `TUNAI`), menguji lompatan `continue` dan hentian `break`, serta memverifikasi batas retry `do-while` agar tidak melebihi batas maksimal. Di samping itu, untuk proyek TypeScript 7 yang dijalankan di mesin CI, biasakan menjalankan `tsc --noEmit` bersamaan dengan `node --test` supaya kesalahan kelengkapan cabang `switch` dan error narrowing union langsung tertangkap sebelum runtime menyentuh data pengguna nyata.

---

## Latihan

Kerjakan keempat latihan di bawah ini lalu verifikasi memakai `tsc --noEmit` dan `node --test`, serta bandingkan hasilnya dengan solusi di folder `solusi/`.

1. **[Dasar]** Buat berkas `hitung-biaya-metode.ts` dan test `hitung-biaya-metode.test.ts` yang menerima `KanalPembayaran` (`"QRIS" | "TRANSFER_BANK" | "KARTU_KREDIT"`), memeriksa nominal dengan guard clause, lalu memetakan tarif admin memakai `switch` exhaustive berpenjaga `never` (gunakan operator ternary untuk membebaskan biaya transfer bank bagi nominal `>= 50_000_000` sen).
   - *Kriteria selesai:* `node .\hitung-biaya-metode.ts` mencetak biaya Rp 4.500 untuk nominal 25 jt sen, dan seluruh kasus di `node --test` lulus termasuk `QRIS` (70.000 sen) dan `KARTU_KREDIT` (450.000 sen).
2. **[Menengah]** Buat modul `filter-slot.ts` yang memilih antrean `PermintaanSlot` memakai `for...of` dengan `continue` untuk slot `"DIBATALKAN"` dan `break` ketika melebihi `maksMenit`. Pastikan `tambahanMenit: 0` tidak diperlakukan salah sebagai falsy (`!== undefined`).
   - *Kriteria selesai:* masukan antrean `A1` (`60` + `0`), `A2` (dibatalkan), `A3` (`90`), `A4` (`60`) dengan batas `160` menit menghasilkan `terpilih: ["A1", "A3"]` dan `terpakaiMenit: 150`.
3. **[Menengah]** Buat modul `guard-validasi-booking.ts` yang mengubah syarat validasi (`tenantSlug`, `durasiMenit`, `totalTagihanSen`, `terverifikasiOtp`) menjadi rangkaian guard clause berujung discriminated union `KeputusanSlot` (`{ diterima: true; kode: "OK" } | { diterima: false; alasan: string }`).
   - *Kriteria selesai:* booking gratis `totalTagihanSen: 0` disetujui `{ diterima: true, kode: "OK" }`, sedangkan tagihan `> 30_000_000` sen tanpa OTP ditolak tepat di guard OTP.
4. **[Tantangan]** Buat perencana kapasitas studio `penjadwal-kapasitas.ts` untuk **studio-senja-rekaan** yang memilih tarif per jam menggunakan exhaustive `switch` (`FOTO_PRODUK`, `REELS_VIDEO`, `SEWA_RUANGAN`), memeriksa jam `1..24` lewat guard clause, membagi jam menjadi blok sesi menggunakan loop `while` berbatas `maksSesi = 12` (`exit code 2` jika melebihi), serta menyimpan seluruh biaya dalam integer sen.
   - *Kriteria selesai:* `node .\src\penjadwal-kapasitas.ts FOTO_PRODUK 5 2` mencetak `3 sesi (5 jam)` dan `Total : Rp 1.250.000`, `SEWA_RUANGAN 15 1` mengembalikan exit code `2`, dan `FOTO_PRODUK 0 2` mengembalikan exit code `1`.

---

## Ringkasan

- Hanya delapan nilai di JavaScript/TypeScript yang bersifat **falsy** (`false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`); selalu lakukan pengecekan eksplisit agar `0` tidak dianggap gagal dan array kosong `[]` tidak dikira terisi.
- Selalu akhiri `case` pada `switch` dengan `break`/`return` dan pasang helper `never` di cabang `default` atas string literal union untuk menjamin **exhaustiveness** saat kompilasi.
- Pakai **`for...of`** untuk array, `for` klasik ketika indeks `i` diperlukan, hindari `for...in` pada array (batasi khusus object dengan `Object.hasOwn`), dan selalu batasi jumlah putaran loop `while`.
- Gabungkan **`continue`**, **`break`**, serta **guard clause** (early return) untuk menjaga alur control flow aplikasi TypeScript dan NestJS tetap rata, ringkas, dan aman di production.

---

## Referensi resmi

- [MDN Web Docs — Falsy & Truthy](https://developer.mozilla.org/en-US/docs/Glossary/Falsy)
- [MDN Web Docs — Loops and iteration (`for...of`, `for...in`, `while`)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Loops_and_iteration)
- [TypeScript Handbook — Exhaustiveness checking with `never`](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#exhaustiveness-checking)
- [Node.js v26 Documentation — TypeScript Support](https://nodejs.org/docs/latest/api/typescript.html)

---

← [02 · Variabel, tipe data & operator](../02-variabel-tipe-data-dan-operator/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [04 · Method & function](../04-method-dan-function/README.md) →
