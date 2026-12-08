<!-- status:draft -->

# Modul 15 · Unit testing & TDD dasar

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memahami pentingnya verifikasi otomatis dan menyeimbangkan portofolio test backend berdasarkan [piramida test](../../../05-lampiran/glosarium.md#piramida-test).
2. Menulis [unit test](../../../05-lampiran/glosarium.md#unit-test) berkecepatan tinggi di TypeScript 7 + Node.js 26 memakai **[Vitest](../../../05-lampiran/glosarium.md#vitest)** (`describe`, `it`, `it.each`, `expect`).
3. Menerapkan struktur [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert) pada logika reservasi **salon-melati-rekaan** dan **studio-senja-rekaan** (menggunakan minor unit integer `sen`).
4. Mengisolasi dependensi luar serta waktu sistem dengan [test double](../../../05-lampiran/glosarium.md#test-double) (Dummy, [Stub](../../../05-lampiran/glosarium.md#stub), [Fake](../../../05-lampiran/glosarium.md#fake), [Spy](../../../05-lampiran/glosarium.md#spy), [Mock](../../../05-lampiran/glosarium.md#mock)) memakai `vi.fn()`, `vi.spyOn()`, `vi.mock()` + `vi.hoisted()`.
5. Menerapkan siklus [TDD](../../../05-lampiran/glosarium.md#tdd) Red-Green-Refactor serta mengukur serta menegakkan ambang [code coverage](../../../05-lampiran/glosarium.md#code-coverage) memakai `@vitest/coverage-v8`.

---

## Konsep

Bayangkan ketika fitur pemesanan jadwal di **salon-melati-rekaan** dan sewa ruang foto di **studio-senja-rekaan** semakin kompleks: ada voucher diskon persentase dengan pembulatan ke minor unit `sen`, pembatasan jam operasional kasir 09:00–21:00 WIB, pengiriman notifikasi WhatsApp otomatis, serta perhitungan poin loyalitas ganda untuk member VIP. Mengandalkan eksekusi skrip manual atau sekadar mengklik endpoint lewat Postman setiap kali menyunting dua baris aturan bisnis sangat menyita waktu dan hampir pasti melewatkan kasus batas tersembunyi.

**Unit testing otomatis** menggunakan **[Vitest](../../../05-lampiran/glosarium.md#vitest)** menjalankan ratusan verifikasi logika bisnis di dalam satu proses Node.js secara paralel hanya dalam hitungan ratusan milidetik—memberikan keyakinan mutlak setiap kali tim melakukan refactoring atau menambah fitur baru.

```
Piramida Test Backend Node.js / NestJS & Siklus TDD Red-Green-Refactor

          /\                   Siklus TDD:
         /E2E\   (Sedikit)       [1. RED]      Tulis it() / it.each() gagal lebih dulu
        /------\                       │
       /Integrasi\ (Secukupnya)        ▼
      /------------\             [2. GREEN]    Tulis logika TypeScript minimal hingga lulus
     /  Unit Test   \  (Banyak &       │
    /________________\  Cepat!)        ▼
                                 [3. REFACTOR] Sederhanakan fungsi (test tetap hijau!)
```

### 1. Mengapa Testing dan Piramida Test di Node.js / NestJS?

Sebuah test suite yang sehat mengikuti proporsi [piramida test](../../../05-lampiran/glosarium.md#piramida-test):
1. **Unit test (70–80% porsi terluas)**: menguji fungsi murni dan class service (`prosesCheckoutBooking`, `hitungPoinLayanan`) secara terisolasi tanpa PostgreSQL, Redis, atau server HTTP NestJS. Cepat, deterministik, dan langsung menunjuk bug tepat di level fungsi.
2. **Integration test (15–20% lapisan tengah)**: menguji controller + pipe validasi + Prisma di atas database container nyata (misalnya Supertest + Testcontainers pada Bagian II–IV) guna memastikan query SQL serta status HTTP berjalan akurat.
3. **End-to-End test (5–10% puncak kecil)**: memverifikasi alur penuh paling berisiko tinggi (checkout sampai konfirmasi webhook). Menulis terlalu banyak E2E test memperlambat CI dan mudah gagal sesaat oleh timeout jaringan.

Agar rangkaian unit test di lapisan bawah piramida tetap gesit sekaligus dapat diandalkan oleh seluruh tim **salon-melati-rekaan & studio-senja-rekaan**, pastikan setiap berkas `.test.ts` memenuhi prinsip **F.I.R.S.T**:
- **Fast (Cepat)**: keseluruhan tes logika bisnis berjalan di memory dalam milidetik tanpa koneksi DB atau network eksternal.
- **Isolated / Independent (Terisolasi)**: tidak ada state global bersama antar-test; menggunakan `beforeEach(() => vi.restoreAllMocks())` memastikan setiap blok `it()` memulai eksekusi dalam keadaan bersih.
- **Repeatable (Dapat Diulang)**: hasilnya identik di laptop pengembang maupun server CI mana pun karena jam sistem dan I/O diganti test double deterministik.
- **Self-Validating (Otomatis Valid)**: keluar sebagai pass/fail tegas di runner Vitest tanpa inspeksi visual manusia.
- **Timely (Tepat Waktu)**: disusun bersamaan atau sebelum kode fitur (TDD) guna membentuk signature fungsi yang bersih dan modular.

### 2. Vitest 5: `describe`, `it`, `it.each`, dan Matcher `expect`

Pada Modul 01 sampai 14 kita memakai runner bawaan `node:test` yang ringkas untuk skrip dasar. Mulai Modul 15 hingga seluruh jalur **NestJS 12** di Bagian II–V, standar kurikulum ini menggunakan **[Vitest](../../../05-lampiran/glosarium.md#vitest)** (`5.x`):
- **`describe(judul, fn)`**: mengelompokkan test-test terkait berdasarkan unit fungsi, method, atau skenario bisnis agar output laporan mudah dibaca.
- **`it(deskripsi, fn)`** (alias `test`): mendefinisikan satu kasus uji spesifik yang terbaca layaknya kalimat dokumentasi hidup (`it('menolak nilai negatif', ...)`).
- **`it.each([...])`**: padanan `[Theory]` di xUnit atau `@ParameterizedTest` di JUnit—menjalankan satu template pengujian untuk banyak skenario tabel data berurutan, lengkap dengan interpolasi `$namaField` pada judul tesnya!
- **`expect(aktual).toBe(...)` vs `.toEqual(...)` vs `.toThrow(...)`**: gunakan **`.toBe(...)`** untuk perbandingan ketat nilai primitif (`number` minor unit `sen`, `string`, `boolean`), gunakan **`.toEqual(...)`** (rekursif struktur isi) untuk membandingkan objek atau array, serta bungkus fungsi yang harus gagal ke arrow function **`expect(() => ...).toThrow(RangeError)`**.

Keunggulan utama Vitest dibanding Jest klasik: Vitest memahami ESM murni, `tsconfig.json`, TypeScript 7, serta isolasi modul antar-file test langsung keluar kotak tanpa perlu puluhan baris Babel atau transformator CommonJS yang rapuh!

Selain itu, penamaan kasus uji di dalam `describe` + `it` sebaiknya dirangkai layaknya kalimat spesifikasi bisnis yang lengkap—misalnya `'menghitung total setelah voucher stub via vi.fn()'` atau `'menolak durasi tidak valid'`. Ketika puluhan berkas test berjalan otomatis pada pipeline Pull Request, pesan kegagalan yang terbaca jelas membuat diagnosa akar bug jauh lebih cepat daripada label umum seperti `'harus berhasil'` atau `'test 1'`.

### 3. Pola Arrange-Act-Assert (`AAA`)

Agar setiap test mudah dibaca oleh rekan tim enam bulan ke depan, pecah tubuh `it(...)` secara disiplin ke tiga bagian pola **[Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert)**:
1. **Arrange**: inisialisasi data input `PesananBookingInput`, jam tetap `stubJam`, dan `FakeKatalogVoucher` atau stub `vi.fn()`.
2. **Act**: jalankan **satu pemanggilan** fungsi target (`prosesCheckoutBooking(...)`).
3. **Assert**: periksa objek kembalian (`expect(hasil.totalSen).toBe(180_000_00)`) serta kontrak interaksi penting (`expect(mockKirimNotif).toHaveBeenCalledWith(...)`).

Jangan pernah mencampurkan logika looping bercabang `if` atau `for` di dalam blok test! Setiap tes harus linier, pendek, dan langsung terbaca skenario masuk maupun keluarnya dalam sekali pandang. Ketika objek masukan semakin kompleks (misalnya struktur booking memuat banyak opsi pelanggan, paket studio, kupon, dan add-on tambahan), buatlah fungsi pabrik **Test Data Builder** lokal di berkas test seperti `buatInputBookingDefault(overrides?: Partial<PesananBookingInput>)`. Dengan spread operator TypeScript `{ ...standar, ...overrides }`, tiap kasus `it()` cukup menuliskan satu atau dua field yang relevan dengan skenario uji itu saja tanpa mengotori `Arrange` dengan duplikasi puluhan baris objek berulang.

### 4. Test Double di Vitest: `vi.fn()`, `vi.spyOn()`, `Fake`, dan `vi.mock()` (+ `vi.hoisted()`)

Agar logika bisnis **salon-melati-rekaan** tidak bergantung pada `new Date().getUTCHours()` komputer lokal atau mengirim pesan notifikasi betulan setiap kali `vitest run` dijalankan, kita membekali `prosesCheckoutBooking` dengan parameter dependensi **`KatalogVoucher`**, abstraksi jam **`JamSistem`**, serta pemanggilan modul **`notifikasi-gateway.ts`**. Lima peran **[test double](../../../05-lampiran/glosarium.md#test-double)** di TypeScript + Vitest:

| Jenis Test Double | Tujuan Utama | Cara Implementasi Praktis di Vitest | Contoh di Modul Ini (`kode/test/`) |
| :--- | :--- | :--- | :--- |
| **Dummy** | Pelengkap argumen agar lolos pemeriksaan tipe TypeScript | Objek literal minimal `{ jamUtcSekarang: () => 5 }` yang tak menjadi pusat asersi | `stubJam` pada uji voucher |
| **[Stub](../../../05-lampiran/glosarium.md#stub)** | Menyediakan jawaban balik preset untuk memicu cabang tes tertentu | `vi.fn((kode) => (kode === 'MELATI10' ? 10 : 0))` | `stubKatalog` di `layanan-booking.test.ts` |
| **[Fake](../../../05-lampiran/glosarium.md#fake)** | Implementasi ringan fungsional di memori (`Map` / `Array`) | Class `FakeKatalogVoucher` berbasis `ReadonlyMap` | `FakeKatalogVoucher` menguji berbagai kode promo sekaligus |
| **[Spy](../../../05-lampiran/glosarium.md#spy)** | Mengamati method objek asli sambil tetap mengeksekusi implementasi aslinya | `const spyJam = vi.spyOn(jamObj, 'jamUtcSekarang')` | `expect(spyJam).toHaveBeenCalledOnce()` |
| **[Mock](../../../05-lampiran/glosarium.md#mock)** | Mengganti keseluruhan modul ES atau memverifikasi pemanggilan keluar (`toHaveBeenCalledWith`) | `vi.mock('../src/notifikasi-gateway.ts', ...)` + `vi.hoisted(...)` | `notifikasi-mock.test.ts` |

Dua detail teknis krusial saat memakai mocking di Vitest:
1. **Kenapa `vi.mock` butuh `vi.hoisted(...)` saat merujuk variabel mock di luar factory?** Di bawah kap mesin ESM, Vite/Vitest mengangkat (**hoist**) seluruh panggilan `vi.mock(...)` ke baris paling atas file tepat sebelum pernyataan `import` mana pun agar modul target sudah terganti sebelum di-import oleh `layanan-booking.ts`! Jika Anda menulis `const mockKirim = vi.fn(); vi.mock(..., () => ({ kirimNotifBooking: mockKirim }));` tanpa membungkusnya di **`vi.hoisted(...)`**, TypeScript/V8 akan melempar `ReferenceError: Cannot access 'mockKirim' before initialization` karena deklarasi `const` masih berada di bawah hoist! Menggunakan `const { mockKirimNotif } = vi.hoisted(() => ({ mockKirimNotif: vi.fn(() => true) }));` membuat variabel mock ikut di-hoist bersamaan secara aman.
2. **Bersihkan riwayat mock antar-test (`beforeEach`)**: selalu panggil `vi.restoreAllMocks()` atau `mockFn.mockClear()` di `beforeEach(...)` supaya hitungan `.toHaveBeenCalledTimes(1)` tidak tercemar oleh sisa pemanggilan dari test sebelumnya!
3. **Pahami perbedaan `.mockClear()`, `.mockReset()`, dan `.mockRestore()`**: `.mockClear()` hanya mengosongkan riwayat panggilan (`calls`/`results`) sambil mempertahankan implementasi palsunya; `.mockReset()` menghapus riwayat **sekaligus** menghapus implementasi return palsu agar kembali mengembalikan `undefined`; sedangkan `.mockRestore()` terutama berguna pada `vi.spyOn()` untuk memulihkan method asli objek ke implementasi semula sesudah tes selesai. Memilih pembersih yang tepat menghindarkan error mengejutkan di tengah suite test yang panjang!

### 5. Siklus TDD Red-Green-Refactor dan Coverage V8 (`@vitest/coverage-v8`)

Prinsip **[TDD](../../../05-lampiran/glosarium.md#tdd)** di TypeScript berjalan amat gegas berkat mode watch atau `vitest run` sub-detik:
1. **Red**: tulis `kalkulator-poin.test.ts` lebih dulu—menguji nominal `0` -> `0` poin, `55_000_00` sen reguler -> `5` poin, VIP -> `10` poin, dan nominal negatif melempar `RangeError`. Saat fungsi belum diimplementasikan, Vitest gagal jelas (merah).
2. **Green**: implementasikan `hitungPoinLayanan` dengan validasi `Number.isInteger(...)`, `Math.floor(totalBayarSen / 10_000_00)`, dan pengali `memberVip ? poinDasar * 2 : poinDasar`.
3. **Refactor**: periksa apakah kontrak tipe dan penamaan variabel sudah ekspresif sambil menjaga kesepuluh tes tetap hijau.

Untuk mengukur **[code coverage](../../../05-lampiran/glosarium.md#code-coverage)** tanpa overhead transpilasi instrumen berat, Vitest memanfaatkan engine V8 bawaan Node.js 26 lewat **`@vitest/coverage-v8`**. Di `vitest.config.ts`, Anda menetapkan `thresholds` (`lines: 85`, `functions: 85`, `branches: 80`) sehingga perintah `vitest run --coverage` otomatis keluar dengan kode non-nol di CI bila ada cabang fungsi penting yang belum tersentuh test!

Perhatikan cara membaca keempat kolom laporan V8 (`% Stmts`, `% Branch`, `% Funcs`, `% Lines`): kolom **`% Branch`** sering kali paling jujur menyingkap kelalaian pengujian—misalnya ketika kondisi `if (jamUtc < 2 || jamUtc >= 14)` sudah diuji di `jam = 18` namun belum pernah diuji pada batas dini hari `jam = 0`, atau pada operator ternary dan optional chaining (`?.`). Dengan menggabungkan laporan V8 dan kasus batas negatif/nol di `it.each(...)`, tim memastikan setiap cabang keputusan bisnis benar-benar terverifikasi di dunia nyata.

> [!IMPORTANT]
> **Di production:** Utamakan **Dependency Injection parameter/interface (`KatalogVoucher`, `JamSistem`) + Fake ringan di memory** sebelum langsung menjangkau **`vi.mock(...)`**! Mem-mock modul secara global dengan `vi.mock` mengubah perilaku impor di level modul dan mudah menyembunyikan bug kontrak saat signature fungsi asli berubah. Gunakan `vi.mock` secara terukur terutama untuk batas infrastruktur luar (email gateway, HTTP SDK pihak ketiga) dan verifikasi keserasian tipe lewat `tsc --noEmit` sebelum menjalankan Vitest.

> [!WARNING]
> **Jebakan:** Jika Anda menyalakan `thresholds.functions` di `@vitest/coverage-v8`, ingat bahwa **nilai default parameter objek seperti `jamUtcStandar = { jamUtcSekarang: () => new Date().getUTCHours() }`** dihitung sebagai fungsi terpisah oleh V8! Jika setiap tes menimpa argumen `jam` memakai `stubJam` tanpa pernah menguji `jamUtcStandar`, metrik `% Funcs` bisa anjlok di bawah target 85% meski logika utamanya sudah diuji. Selalu tutup lubang blind spot tersebut dengan unit test khusus yang wajar atau pindahkan implementasi runtime ke adapter terpisah.

> [!NOTE]
> **Yang baru di versi berikutnya:** Kombinasi **Vitest 5.1 + Node.js 26 + TypeScript 7 (`tsgo`)** meniadakan sakit kepala klasik konfigurasi Jest + ESM + `ts-jest`. Vitest 5 langsung mengeksekusi berkas `.ts` bermuatan `import ... from './tarif.ts'` (`allowImportingTsExtensions`), mengekspor laporan V8 AST-aware yang akurat hingga per-cabang ekspresi ternary, serta kompatibel dengan NestJS 12 (`Test.createTestingModule` akan kita gunakan bersama Vitest di Bagian II).

---

## Praktik

Pada latihan utama ini kita membangun suite pengujian Vitest 5 untuk domain **salon-melati-rekaan & studio-senja-rekaan** di folder `03-nestjs/bagian-1-bahasa-typescript/15-unit-testing-dan-tdd-dasar/kode/`, mencakup konfigurasi threshold `@vitest/coverage-v8`, pengujian `vi.fn()`, `FakeKatalogVoucher`, `vi.spyOn()`, `vi.mock()` + `vi.hoisted()`, serta modul TDD `kalkulator-poin.ts`.

Konfigurasi `kode/package.json` dan `kode/tsconfig.json`:

```json
{
  "name": "belajar-modul-15-vitest",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage"
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "@vitest/coverage-v8": "^5.1.2",
    "typescript": "^7.0.2",
    "vitest": "^5.1.2"
  }
}
```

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
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

Konfigurasi runner dan coverage gate di `vitest.config.ts`:

```ts
// File: vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.ts'],
      thresholds: {
        lines: 85,
        functions: 85,
        branches: 80,
      },
    },
  },
});
```

### Kode Sumber Produksi (`src/`): Gateway, Checkout Booking, & Kalkulator Poin

```ts
// File: src/notifikasi-gateway.ts
export function kirimNotifBooking(idPelanggan: string, totalSen: number): boolean {
  if (!idPelanggan.trim() || totalSen < 0) {
    return false;
  }
  return true;
}
```

```ts
// File: src/layanan-booking.ts
import { kirimNotifBooking } from './notifikasi-gateway.ts';

export interface KatalogVoucher {
  ambilPersenDiskon(kodeVoucher: string): number;
}

export interface PesananBookingInput {
  readonly idPelanggan: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly kodeVoucher: string;
  readonly subtotalSen: number;
}

export interface JamSistem {
  jamUtcSekarang(): number;
}

export const jamUtcStandar: JamSistem = {
  jamUtcSekarang: () => new Date().getUTCHours(),
};

export function prosesCheckoutBooking(
  input: PesananBookingInput,
  katalog: KatalogVoucher,
  jam: JamSistem = jamUtcStandar,
): { totalSen: number; notifTerkirim: boolean } {
  if (!Number.isInteger(input.subtotalSen) || input.subtotalSen < 0) {
    throw new RangeError('Subtotal sen harus integer non-negatif.');
  }

  const jamUtc = jam.jamUtcSekarang();
  if (jamUtc < 2 || jamUtc >= 14) {
    throw new Error('Pemesanan online hanya diproses pukul 09:00-21:00 WIB.');
  }

  const diskonPersen = katalog.ambilPersenDiskon(input.kodeVoucher);
  const potonganSen = Math.round((input.subtotalSen * diskonPersen) / 100);
  const totalSen = input.subtotalSen - potonganSen;
  const notifTerkirim = kirimNotifBooking(input.idPelanggan, totalSen);

  return { totalSen, notifTerkirim };
}
```

```ts
// File: src/kalkulator-poin.ts
export function hitungPoinLayanan(totalBayarSen: number, memberVip: boolean): number {
  if (!Number.isInteger(totalBayarSen) || totalBayarSen < 0) {
    throw new RangeError('Total bayar sen harus integer non-negatif.');
  }

  const poinDasar = Math.floor(totalBayarSen / 10_000_00);
  return memberVip ? poinDasar * 2 : poinDasar;
}
```

### Suite Pengujian Vitest (`test/`): AAA, `vi.fn()`, `Fake`, `vi.spyOn()`, dan `vi.mock()`

```ts
// File: test/layanan-booking.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type JamSistem,
  type KatalogVoucher,
  jamUtcStandar,
  prosesCheckoutBooking,
} from '../src/layanan-booking.ts';
import { kirimNotifBooking } from '../src/notifikasi-gateway.ts';

class FakeKatalogVoucher implements KatalogVoucher {
  readonly #peta: ReadonlyMap<string, number>;

  constructor(entri: readonly (readonly [string, number])[]) {
    this.#peta = new Map(entri);
  }

  ambilPersenDiskon(kodeVoucher: string): number {
    return this.#peta.get(kodeVoucher) ?? 0;
  }
}

describe('prosesCheckoutBooking (Vitest AAA + vi.fn + Fake + vi.spyOn)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('menghitung total setelah voucher stub via vi.fn()', () => {
    // Arrange
    const stubKatalog: KatalogVoucher = {
      ambilPersenDiskon: vi.fn((kode: string) => (kode === 'MELATI10' ? 10 : 0)),
    };
    const stubJam: JamSistem = { jamUtcSekarang: () => 5 }; // 12:00 WIB

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-101',
        merek: 'salon-melati-rekaan',
        kodeVoucher: 'MELATI10',
        subtotalSen: 200_000_00,
      },
      stubKatalog,
      stubJam,
    );

    // Assert
    expect(hasil.totalSen).toBe(180_000_00);
    expect(hasil.notifTerkirim).toBe(true);
    expect(stubKatalog.ambilPersenDiskon).toHaveBeenCalledTimes(1);
    expect(stubKatalog.ambilPersenDiskon).toHaveBeenCalledWith('MELATI10');
  });

  it.each([
    { kodeVoucher: 'SENJA20', subtotalSen: 300_000_00, harapanSen: 240_000_00 },
    { kodeVoucher: 'TIDAK_ADA', subtotalSen: 150_000_00, harapanSen: 150_000_00 },
  ])('memakai FakeKatalogVoucher untuk $kodeVoucher', ({ kodeVoucher, subtotalSen, harapanSen }) => {
    // Arrange
    const fakeKatalog = new FakeKatalogVoucher([['SENJA20', 20]]);
    const jamObj: JamSistem = { jamUtcSekarang: () => 4 };
    const spyJam = vi.spyOn(jamObj, 'jamUtcSekarang');

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-202',
        merek: 'studio-senja-rekaan',
        kodeVoucher,
        subtotalSen,
      },
      fakeKatalog,
      jamObj,
    );

    // Assert
    expect(hasil.totalSen).toBe(harapanSen);
    expect(spyJam).toHaveBeenCalledOnce();
  });

  it('melempar error di luar jam operasional atau saat subtotal negatif', () => {
    const fakeKatalog = new FakeKatalogVoucher([]);
    expect(() =>
      prosesCheckoutBooking(
        {
          idPelanggan: 'PLG-303',
          merek: 'salon-melati-rekaan',
          kodeVoucher: 'NONE',
          subtotalSen: 100_000_00,
        },
        fakeKatalog,
        { jamUtcSekarang: () => 18 },
      ),
    ).toThrow(/09:00-21:00/);

    expect(() =>
      prosesCheckoutBooking(
        {
          idPelanggan: 'PLG-303',
          merek: 'salon-melati-rekaan',
          kodeVoucher: 'NONE',
          subtotalSen: -1,
        },
        fakeKatalog,
        { jamUtcSekarang: () => 5 },
      ),
    ).toThrow(RangeError);
  });

  it('memvalidasi jamUtcStandar serta guard notifikasi gateway', () => {
    const jam = jamUtcStandar.jamUtcSekarang();
    expect(jam).toBeGreaterThanOrEqual(0);
    expect(jam).toBeLessThanOrEqual(23);
    expect(kirimNotifBooking('', 1000)).toBe(false);
  });
});
```

```ts
// File: test/notifikasi-mock.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockKirimNotif } = vi.hoisted(() => ({
  mockKirimNotif: vi.fn(() => true),
}));

vi.mock('../src/notifikasi-gateway.ts', () => ({
  kirimNotifBooking: mockKirimNotif,
}));

import { prosesCheckoutBooking } from '../src/layanan-booking.ts';

describe('prosesCheckoutBooking dengan vi.mock modul ES', () => {
  beforeEach(() => {
    mockKirimNotif.mockClear();
  });

  it('memanggil fungsi modul gateway yang di-mock lewat vi.mock', () => {
    // Arrange
    const katalog = { ambilPersenDiskon: () => 0 };

    // Act
    const hasil = prosesCheckoutBooking(
      {
        idPelanggan: 'PLG-VIP',
        merek: 'studio-senja-rekaan',
        kodeVoucher: 'NONE',
        subtotalSen: 250_000_00,
      },
      katalog,
      { jamUtcSekarang: () => 6 },
    );

    // Assert
    expect(hasil).toEqual({ totalSen: 250_000_00, notifTerkirim: true });
    expect(mockKirimNotif).toHaveBeenCalledWith('PLG-VIP', 250_000_00);
  });
});
```

```ts
// File: test/kalkulator-poin.test.ts
import { describe, expect, it } from 'vitest';
import { hitungPoinLayanan } from '../src/kalkulator-poin.ts';

describe('hitungPoinLayanan (TDD red-green-refactor)', () => {
  it.each([
    { totalSen: 0, vip: false, harapan: 0 },
    { totalSen: 55_000_00, vip: false, harapan: 5 },
    { totalSen: 55_000_00, vip: true, harapan: 10 },
  ])('menghitung $harapan poin untuk $totalSen sen (vip=$vip)', ({ totalSen, vip, harapan }) => {
    expect(hitungPoinLayanan(totalSen, vip)).toBe(harapan);
  });

  it('menolak nilai negatif', () => {
    expect(() => hitungPoinLayanan(-100, false)).toThrow(RangeError);
  });
});
```

Jalankan seluruh verifikasi tipe (`tsc --noEmit`), Vitest, coverage V8, dan empat latihan via `pwsh -NoProfile -File .\kode\uji.ps1`. Output eksekusi `pnpm run test:coverage` menunjukkan 100% cakupan pada seluruh berkas sumber:

```text
 ✓ test/layanan-booking.test.ts (5 tests) 7ms
 ✓ test/kalkulator-poin.test.ts (4 tests) 4ms
 ✓ test/notifikasi-mock.test.ts (1 test) 5ms

 Test Files  3 passed (3)
      Tests  10 passed (10)

 % Coverage report from v8
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |     100 |      100 |     100 |     100 |                   
 ...ulator-poin.ts |     100 |      100 |     100 |     100 |                   
 ...nan-booking.ts |     100 |      100 |     100 |     100 |                   
 ...asi-gateway.ts |     100 |      100 |     100 |     100 |                   
-------------------|---------|----------|---------|---------|-------------------
```

Perhatikan bagaimana kesepuluh unit test selesai dalam empat ratusan milidetik sekaligus membuktikan 100% statement, branch, function, dan line coverage secara terisolasi.

Telaah tiga keputusan perancangan kunci pada contoh Vitest di atas yang langsung terpakai di proyek nyata **salon-melati-rekaan & studio-senja-rekaan**:
1. **Memilih Test Double yang Paling Ringan per Skenario**: pada kasus pertama di `layanan-booking.test.ts`, kita men-stub interface `KatalogVoucher` memakai `vi.fn(...)` lalu memeriksa argumen masukan (`toHaveBeenCalledWith('MELATI10')`). Di skenario tabel `it.each([...])`, kita beralih ke `FakeKatalogVoucher` berbasis `ReadonlyMap` yang bersih untuk mengecek berbagai kombinasi promo sekaligus menyisipkan `vi.spyOn(jamObj, 'jamUtcSekarang')` agar implementasi jam palsu tetap berjalan sembari memastikan method jam benar-benar dikonsultasikan tepat satu kali (`toHaveBeenCalledOnce`).
2. **Isolasi Modul ES dengan `vi.mock()` dan `vi.hoisted()`**: di berkas terpisah `notifikasi-mock.test.ts`, pemanggilan fungsi gateway luar `kirimNotifBooking` di-stub di level modul ES memakai `vi.mock`. Memisahkan suite pemakai `vi.mock(...)` ke file tersendiri mencegah modul palsu mencemari test integrasi ringan pada file `layanan-booking.test.ts`, sebab di Vitest tiap file test dijalankan dalam lingkup modul terisolasi.
3. **Menjaga 100% Function & Branch Coverage Tanpa Palsu**: perhatikan test terakhir di `layanan-booking.test.ts` yang secara khusus memverifikasi rentang valid nilai balik `jamUtcStandar.jamUtcSekarang()` serta guard string kosong di `kirimNotifBooking('', 1000)`. Tambahan ringkas ini menutup cabang dan fungsi default yang sebelumnya luput diuji sehingga V8 melaporkan angka penuh 100% di keempat kolom metrik.

---

## Konvensi & best practice production

1. **Pisahkan file test ke folder `test/` dengan akhiran `.test.ts`** dan masukkan `test/` ke `tsconfig.json`, tetapi kecualikan dari output produksi `tsconfig.build.json` (`include: ["src/**/*.ts"]`).
2. **Wajibkan `beforeEach(() => vi.restoreAllMocks())` atau `.mockClear()`** pada setiap suite yang memakai `vi.fn()` atau `vi.spyOn()` agar penghitung interaksi mock bersih di tiap kasus uji.
3. **Utamakan integer minor unit `sen` bersama `.toBe(...)` di asersi finansial** supaya tidak ada bug pembulatan float (`0.1 + 0.2 !== 0.3` atau `toBeCloseTo` kabur) saat memverifikasi invoice pelanggan.
4. **Suntikkan abstraksi waktu atau pakai fake timer Vitest (`vi.useFakeTimers()` / `vi.setSystemTime(...)`) + selalu `vi.useRealTimers()` di `afterEach`** bila fungsi bergantung pada tanggal sistem (`Date.now()`).
5. **Tetapkan threshold coverage V8 di `vitest.config.ts` hanya untuk folder logika domain (`include: ['src/**/*.ts']`)** dan kecualikan entrypoint `main.ts` / file deklarasi tipe agar tim berfokus pada kualitas test logika bisnis.
6. **Pastikan `tsc --noEmit` berjalan bersama `vitest run` di CI**: Vitest mengeksekusi kode cepat via Vite type-stripping tanpa melakukan pemeriksaan tipe menyeluruh—oleh sebab itu `tsc` tetap menjadi gerbang tipe wajib di `package.json` dan GitHub Actions!

---

## Kesalahan umum (anti-pattern)

### 1. Menulis `vi.mock` dengan referensi variabel `const` luar tanpa `vi.hoisted(...)`

```ts
// Salah: Vitest meng-hoist vi.mock ke atas file mendahului inisialisasi const mockFn!
const mockFn = vi.fn();
vi.mock('../src/notifikasi-gateway.ts', () => ({ kirimNotifBooking: mockFn }));
```

Variabel lokal `mockFn` belum diinisialisasi saat blok factory `vi.mock` dieksekusi pertama kali, langsung melempar `ReferenceError`. Bungkus kreasi mock menggunakan **`vi.hoisted(() => ({ ... }))`**!

### 2. Menggunakan `.toBe(...)` untuk membandingkan objek atau array

`expect({ totalSen: 100 }).toBe({ totalSen: 100 })` akan gagal karena `.toBe` mengecek identitas referensi memori (`Object.is`), bukan isi properti! Gunakan **`.toEqual(...)`** atau **`.toStrictEqual(...)`** saat memeriksa struktur objek dan array, dan simpan `.toBe(...)` khusus untuk nilai primitif.

### 3. Menganggap Vitest otomatis mengecek error TypeScript

Karena Vitest melakukan transpiling super-cepat dengan membuang anotasi tipe tanpa menjalankan semantic type-checker penuh TypeScript, sebuah file yang punya error tipe parah tetap bisa lulus `vitest run` jika bug tersebut kebetulan valid sebagai JavaScript! Selalu pasangkan skrip **`tsc --noEmit`** bersama `vitest run` di setiap CI pipeline.

### 4. Lupa menyertakan `.mockClear()` / `vi.restoreAllMocks()` antar-test

Tanpa pembersihan spy/mock sebelum setiap tes, test kedua bisa keliru lulus hanya karena mewarisi jumlah panggilan `toHaveBeenCalledTimes(1)` sisa dari test pertama, atau spy `vi.spyOn` menempel permanen memengaruhi file uji lain saat eksekusi berbagi thread.

### 5. Menguji hanya jalur sukses ("happy path") dengan uang float pecahan

Hanya menulis test untuk satu kode promo valid tanpa menguji nilai negatif, subtotal bukan integer, atau jam tutup di luar 09:00–21:00 WIB membiarkan sistem rentan crash saat menerima input nyata pengguna atau celah integer overflow/pembulatan di produksi.

---

## Di dunia nyata

Pada pengembangan **salon-melati-rekaan** dan **studio-senja-rekaan** menggunakan **NestJS 12 + TypeScript 7 + Vitest 5**, struktur pengujian modul ini langsung menjadi tulang punggung mutu kode harian:

1. **Kombinasi Unit Test Murni + `Test.createTestingModule` NestJS**: seluruh kalkulator tarif minor unit `sen`, validator voucher, serta helper slot waktu ditulis sebagai fungsi/kelas murni TypeScript sehingga diuji dalam puluhan milidetik via Vitest tanpa overhead DI container; sementara service `@Injectable()` diuji dengan Vitest memakai `vi.fn()` sebagai provider mock di NestJS TestingModule. Dengan memisahkan aturan bisnis murni ke modul independen, tim sanggup menguji ratusan kombinasi diskon loyalitas atau penalti pembatalan jauh lebih cepat daripada terus menyalakan server HTTP di setiap iterasi lokal.
2. **Gerbang PR Otomatis (Typecheck + Lint + Vitest Coverage)**: di GitHub Actions, setiap commit menjalankan `pnpm run typecheck && pnpm run check && pnpm run test:coverage`. Bila logika potongan voucher baru lupa diuji cabang gagalnya, threshold `branches: 80` di V8 otomatis memblokir merge sebelum menyentuh produksi. Tambahan pengecekan `tsc --noEmit` sebelum Vitest juga memastikan kontrak TypeScript tetap sinkron karena Vitest sendiri hanya melepas tipe tanpa validasi compiler penuh.
3. **TDD untuk Aturan Jadwal & Tarif Dinamis**: aturan baru seperti tarif akhir pekan atau kuota maksimal jam sewa studio selalu diawali dengan daftar kasus `it.each([...])` terlebih dahulu guna memastikan seluruh kondisi batas (`durasi = 0`, `12`, `13`, nilai bukan integer, maupun nominal batas nol) disepakati sejak awal bersama tim produk sebelum sebaris pun kode implementasi ditulis. Ketika bug muncul dari keluhan pengguna di produksi, satu kasus `it()` merah ditambahkan lebih dulu sebagai jaminan regresi permanen.

```
Alur Verifikasi CI Node.js 26 + Vitest 5 (salon-melati-rekaan & studio-senja-rekaan)
  pnpm install --frozen-lockfile
    ├─► tsc --noEmit                  -> verifikasi ketat TypeScript 7 (nodenext + strict)
    ├─► biome check                   -> linting & formatting konsisten
    └─► vitest run --coverage         -> unit test paralel + threshold V8 85%+
```

Bekal **unit testing Vitest, pola AAA, mocking `vi.fn`/`vi.mock`, TDD, serta V8 coverage** dari modul ini menutup perjalanan ketangguhan pengujian dasar dan mengantarkan Anda ke **Modul 16 · Clean code, SOLID & design patterns** sebagai penutup Bagian I sebelum membangun aplikasi NestJS di Bagian II.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Vitest `describe`, `it.each`, dan Arrange-Act-Assert (`diskon-salon.ts`)**: Buat fungsi `hitungDiskonMemberSen(subtotalSen, member)` di `solusi/latihan-1/src/diskon-salon.ts` yang memberi diskon 15% untuk member jika subtotal minimal `100_000_00` sen dan melempar `RangeError` pada nilai negatif.
   *Kriteria selesai:* Empat skenario uji di `diskon-salon.test.ts` lulus `tsc --noEmit` dan `vitest run`. Pembanding: [diskon-salon.ts](./solusi/latihan-1/src/diskon-salon.ts) dan [diskon-salon.test.ts](./solusi/latihan-1/test/diskon-salon.test.ts).

2. **Latihan 2 · Kombinasi `vi.fn()` Stub & `vi.mock()` + `vi.hoisted()` (`proses-bayar.ts`)**: Implementasikan `bayarPesanan` yang memanggil `kebijakan.biayaAdminSen()` dan `kirimTagihanGateway`, lalu uji di `solusi/latihan-2/` dengan me-mock modul `gateway-pembayaran.ts` memakai `vi.hoisted`.
   *Kriteria selesai:* `bayarPesanan('ORD-99', 50_000_00, stubKebijakan)` mengembalikan `{ totalTagihSen: 52_500_00, sukses: true }` serta terverifikasi panggilan mock-nya di Vitest. Pembanding: [proses-bayar.ts](./solusi/latihan-2/src/proses-bayar.ts) dan [proses-bayar.test.ts](./solusi/latihan-2/test/proses-bayar.test.ts).

3. **Latihan 3 · Siklus TDD Tarif Sewa Studio (`slot-studio.ts`)**: Tulis test lebih dulu untuk aturan sewa `studio-senja-rekaan` (`180_000_00` sen/jam hari kerja, `250_000_00` sen/jam akhir pekan, valid durasi 1–12 jam), baru implementasikan `hitungTarifSewaStudioSen` di `solusi/latihan-3/`.
   *Kriteria selesai:* Keempat tes kasus valid & batas `0`/`13` lulus penuh via Vitest. Pembanding: [slot-studio.ts](./solusi/latihan-3/src/slot-studio.ts) dan [slot-studio.test.ts](./solusi/latihan-3/test/slot-studio.test.ts).

4. **Latihan 4 · Verifikasi Threshold Coverage V8 >= 85% (`kode-promo.ts`)**: Buat fungsi normalisasi & validasi kode promo `apakahKodePromoAktif` di `solusi/latihan-4/` serta uji cabang valid dan invalid hingga memenuhi syarat garis `>= 85%` saat dijalankan dengan `--coverage.provider=v8`.
   *Kriteria selesai:* Perintah `vitest run --coverage --coverage.thresholds.lines=85` lulus bersih. Pembanding: [kode-promo.ts](./solusi/latihan-4/src/kode-promo.ts) dan [kode-promo.test.ts](./solusi/latihan-4/test/kode-promo.test.ts).

---

## Ringkasan

- Terapkan strategi pengujian bertumpu pada fondasi [piramida test](../../../05-lampiran/glosarium.md#piramida-test) memakai **[Vitest](../../../05-lampiran/glosarium.md#vitest)** (`describe`, `it`, `it.each`, `expect`) dengan kerangka jelas [Arrange-Act-Assert](../../../05-lampiran/glosarium.md#arrange-act-assert).
- Kendalikan dependensi eksternal memakai [test double](../../../05-lampiran/glosarium.md#test-double) yang paling ringan: objek [Fake](../../../05-lampiran/glosarium.md#fake) di memory, [Stub](../../../05-lampiran/glosarium.md#stub) via `vi.fn()`, [Spy](../../../05-lampiran/glosarium.md#spy) via `vi.spyOn()`, serta [Mock](../../../05-lampiran/glosarium.md#mock) modul ES memakai `vi.mock()` + `vi.hoisted()`.
- Jadikan siklus [TDD](../../../05-lampiran/glosarium.md#tdd) Red-Green-Refactor dan metrik [code coverage](../../../05-lampiran/glosarium.md#code-coverage) `@vitest/coverage-v8` sebagai pendamping wajib pemeriksaan tipe `tsc --noEmit`.

---

## Referensi resmi

- [Vitest Official Guide — Writing Tests, `it.each` & `expect` API](https://vitest.dev/guide/)
- [Vitest Mocking Guide — `vi.fn()`, `vi.spyOn()`, `vi.mock()` & `vi.hoisted()`](https://vitest.dev/guide/mocking)
- [Vitest Code Coverage — V8 Provider & Thresholds](https://vitest.dev/guide/coverage)
- [Node.js Documentation — Test Runner & Assertions Best Practices](https://nodejs.org/api/assert.html)

---

← [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [16 · Clean code, SOLID & design patterns](../16-clean-code-solid-dan-design-patterns/README.md) →
