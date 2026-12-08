<!-- status:draft -->
# Modul 07 · OOP 1: class, object & encapsulation

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Merancang [class](../../../05-lampiran/glosarium.md#class), [constructor](../../../05-lampiran/glosarium.md#constructor), dan [field](../../../05-lampiran/glosarium.md#field) secara eksplisit pada mode kompilasi TypeScript 7 `erasableSyntaxOnly` untuk domain **salon-melati-rekaan** serta **studio-senja-rekaan**.
2. Membedakan [access modifier](../../../05-lampiran/glosarium.md#access-modifier) compile-time TypeScript (`public`, `private`, `protected`) dari [private field (#private)](../../../05-lampiran/glosarium.md#private-field) runtime asli ECMAScript (`#saldoSen`).
3. Menjelaskan cara kerja [parameter properties](../../../05-lampiran/glosarium.md#parameter-properties) di NestJS beserta kompromi kompatibilitasnya saat menjalankan TypeScript langsung di Node.js 26 menggunakan type stripping.
4. Menerapkan [getter dan setter](../../../05-lampiran/glosarium.md#getter-setter) bervalidasi invariant serta member [static](../../../05-lampiran/glosarium.md#static) (factory method dan counter terenkapsulasi).
5. Memilih dengan tepat antara [interface](../../../05-lampiran/glosarium.md#interface) vs [type alias](../../../05-lampiran/glosarium.md#type-alias) serta antara **object literal + pure function** vs **class terenkapsulasi**.

---

## Konsep

Tidak seperti Java dan C# di mana seluruh fungsi harus hidup di dalam class, TypeScript berdiri di atas JavaScript yang bersifat multi-paradigma: modul berisi fungsi murni dan object literal sah sepenuhnya tanpa perlu membungkus semuanya dengan kata kunci `class`. Namun dalam arsitektur backend NestJS — misalnya controller, service berinjeksi dependency, serta entitas domain dengan aturan invariant seperti saldo deposit yang tidak boleh minus — `class` tetap memainkan peranan sentral. Kunci menjadi engineer TypeScript yang matang adalah memahami lapisan mana yang murni ada saat compile time (yang langsung dilucuti ketika Node.js 26 menjalankan kode) dan mekanisme mana yang sungguh-sungguh ditegakkan oleh engine V8 saat runtime!

### Analogi di salon-melati-rekaan dan studio-senja-rekaan

Bayangkan loker penyimpanan deposit pelanggan serta kartu tagihan harian di **salon-melati-rekaan** dan **studio-senja-rekaan**:

- **Modifier `private` TypeScript vs `#private` ECMAScript** ibarat tulisan stiker "Khusus Staf" di luar laci yang terbuka kuncinya vs brankas besi berpin sungguhan. Selama tim internal disiplin mengikuti compiler TypeScript (membaca aturan stiker), tidak ada yang mengintip isi laci. Namun begitu script JavaScript luar (atau `Object.keys(akun)`) memeriksa isi laci saat program berjalan, properti `private labelCompileTime` terlihat telanjang di luar, sedangkan `#saldoSen` sungguh terkunci di dalam mesin runtime V8 dan tidak dapat diakses atau muncul di hasil serialisasi JSON.
- **Class `AkunDepositLayanan` vs object literal `{ ... }` DTO**: saldo deposit pelanggan yang punya aturan batas minimum, top-up validasi integer, dan penarikan berbatas saldo cocok dimodelkan sebagai `class` dengan `#private` state terjaga. Sebaliknya, slip tagihan keluar API (`RingkasanTagihanDto`) yang sekadar membawa tiga nilai statis dari fungsi hitung murni tidak butuh class berbobot — cukup object literal polos bertipe `interface`.

Bagaimana JavaScript V8 mengelola `class` di memori? Meski secara sintaks terasa mirip C# dan Java, `class` di JavaScript tetap dibangun di atas mekanisme **prototype** dan **hidden class (Shapes)** milik V8. Seluruh method instance seperti `topUp` dan `cobaPotongTagihan` disimpan hanya satu kali pada `AkunDepositLayanan.prototype`, bukan diduplikasi pada tiap seribu objek `akun` di memori heap. Sedangkan properti `#saldoSen` dikelola melalui internal private-element slot pada mesin runtime V8 yang tidak bisa dicapai dengan indeks string `akun['#saldoSen']` maupun daftar refleksi `Reflect.ownKeys(akun)`.

### Class, constructor, explicit fields, dan Parameter Properties

Pada TypeScript standar dengan `"strict": true` (`strictPropertyInitialization`), setiap field class wajib diinisialisasi langsung pada deklarasinya atau pasti terisi di dalam body `constructor`. Untuk field yang hanya ditetapkan sekali saat konstruksi dan tidak boleh diubah lagi, tambahkan modifier `readonly`:

```typescript
export class AkunDepositLayanan {
  readonly kode: string;
  readonly tenant: JenisTenant;
  #saldoSen: number;

  constructor(kode: string, tenant: JenisTenant, saldoAwalSen: number) {
    if (saldoAwalSen < 0) {
      throw new RangeError('Saldo awal tidak boleh negatif.');
    }
    this.kode = kode.trim().toUpperCase();
    this.tenant = tenant;
    this.#saldoSen = saldoAwalSen;
  }
}
```

Anda mungkin pernah melihat sintaks ringkas yang sangat populer di dokumentasi resmi NestJS bernama **[parameter properties](../../../05-lampiran/glosarium.md#parameter-properties)**, di mana access modifier ditulis langsung di daftar argumen constructor sehingga menyingkat deklarasi field sekaligus penugasannya:

```typescript
// Pseudo-code (catatan: syntax parameter properties tidak lolos mode erasableSyntaxOnly)
class BookingServiceNest {
  constructor(private readonly repo: BookingRepo) {}
}
```

Mengapa di kode praktik modul ini kita memilih menulis deklarasi field secara eksplisit alih-alih menggunakan parameter properties? Karena di TypeScript modern yang dipadukan dengan Node.js 26 native type stripping (ditandai oleh flag `"erasableSyntaxOnly": true` di `tsconfig.json`), Node.js hanya **mengosongkan anotasi tipe** menjadi spasi sebelum menjalankan file `.ts` langsung tanpa tahap transformasi AST kompleks. Parameter properties adalah salah satu dari sedikit fitur TypeScript lama (bersama `enum` tradisional dan `namespace` bernilai) yang **menyuntikkan kode baru** (`this.repo = repo;`) ke dalam constructor saat transpiled — sehingga ditolak ketika `erasableSyntaxOnly` aktif! Di aplikasi NestJS penuh yang memakai builder compiler (`tsc` penuh atau SWC), parameter properties tetap sah dipakai di controller dan provider; sedangkan untuk library bersama dan skrip Node.js 26 langsung, field eksplisit memberi portabilitas 100% tanpa build step.

### Access modifier compile-time vs hard private (#private) di runtime

Tabel berikut membandingkan empat tingkat kontrol visibilitas pada class TypeScript modern:

| Modifier | Cek saat compile? | Tersembunyi saat runtime V8? | Muncul di `Object.keys` / `JSON.stringify`? | Kapan dipakai? |
| :--- | :--- | :--- | :--- | :--- |
| `public` (default) | Terbuka penuh | Ya, properti biasa | Ya | Method bisnis publik, property `readonly` DTO |
| `protected` | Class & subclass | Tidak, tetap properti JS biasa | Ya | Hook method subclass di compiler check |
| `private` (TS) | Class sendiri | Tidak, tetap properti JS biasa! | Ya (`labelCompileTime` muncul!) | Hanya bila butuh pemeriksaan statis ringan tanpa proteksi serialization |
| `#namaField` (ES) | Class sendiri | **Ya sepenuhnya!** | **Tidak (tersembunyi penuh)** | State sensitif domain (`#saldoSen`), mencegah bocor ke JSON maupun kode JS tak bertipe |

Bukti langsung perbedaan ini akan Anda lihat pada output program `cli-oop.ts`: `Object.keys(akun)` memuat `'labelCompileTime'` (meskipun dideklarasikan `private` di TypeScript!), namun sama sekali **tidak memuat** `'#saldoSen'` karena sintaks `#` adalah fitur standar ECMAScript (bukan sekadar penghapusan tipe compile-time) sehingga aman terhadap intipan luar maupun kebocoran tak sengaja saat `JSON.stringify(akun)` dipanggil.

> [!WARNING]
> **Jebakan:** Selain berbeda di level runtime, perlu dicatat bahwa object literal yang berisi keyword `private` pada class TypeScript berisiko mengekspos field internal apabila developer keliru mengembalikan instance class entity langsung dari endpoint controller NestJS (`return akun;`) ke `res.json`! Menggunakan `#private` membuat state tersebut otomatis tidak ter-serialisasi, atau jauh lebih baik lagi: selalu petakan entity ke DTO object literal lewat method eksplisit seperti `.keDto(...)`.

### Getter/setter dan static members

Accessor **`get`** dan **`set`** di TypeScript bekerja tanpa mengubah cara pemanggil mengakses properti dari luar: pemanggil membaca `akun.saldoSen` atau menetapkan `akun.label = 'Member VIP'`, sementara di balik layar fungsi getter/setter mengeksekusi validasi.

1. **`get` tanpa `set`** menciptakan properti baca-saja yang dihitung atau diekspos aman (`get saldoSen(): number { return this.#saldoSen; }`), memastikan pembaca di luar class hanya bisa melihat saldo namun tidak pernah mengubah angkanya secara langsung.
2. **`set` bervalidasi** memastikan perubahan seperti pengubahan label langsung menolak string kosong sebelum menyentuh field internal.
3. **`static` properties & methods** menempel ke fungsi konstruktor class itu sendiri. Memadukan **`static #jumlahAkun = 0`** (static private ECMAScript!) dengan static getter **`static get jumlahAkunDibuat()`** menjaga counter global maupun factory method `AkunDepositLayanan.buatStandar(...)` tetap rapi tanpa memberi celah kode luar me-reset angkanya seenaknya (`AkunDepositLayanan.jumlahAkunDibuat = 0` langsung ditolak!).

> [!IMPORTANT]
> **Di production:** Pada server NestJS yang melayani ribuan request konkuren lewat event loop, hindari menyimpan cache data transaksi pengguna di properti `static` class service maupun module variable yang terus membesar tanpa batas waktu. Gunakan scope injection standar (`Scope.DEFAULT` singleton yang stateless) dan simpan state transaksi ke database PostgreSQL atau Redis eksternal, bukan di variabel `static` memori proses Node.js.

### Interface vs type alias serta object literal vs class

Dua pertanyaan paling sering diajukan developer saat berpindah dari C#/Java ke TypeScript adalah kapan memakai `interface` dibanding `type`, dan kapan cukup memakai object literal tanpa membuat `class`:

1. **`interface` vs `type` alias**:
   - Gunakan **`interface`** untuk mendefinisikan kontrak bentuk **object** maupun kontrak class yang akan di-`implements` (`interface RingkasanTagihanDto { ... }`). Keunggulan spesifik `interface` adalah **declaration merging** (berguna saat menambah definisi library eksternal seperti `Express.Request`) dan pesan error kompilasi compiler yang umumnya lebih singkat serta deskriptif.
   - Gunakan **`type` alias** untuk **union** (`type JenisTenant = 'salon-melati-rekaan' | 'studio-senja-rekaan'`), **tuple** (`readonly [string, number]`), **intersection**, dan **utility mapped types** (`Record`, `Pick`, `Omit`) yang tidak dapat diungkapkan oleh `interface`.
2. **Object literal + pure function vs Class**:
   - Di C# dan Java Anda sering terpaksa membuat class DTO hanya untuk mengemas tiga field. Di TypeScript yang bersistem **structural typing**, `return { kodeBooking, tenant, totalSen }` menghasilkan object polos yang ringan di memori V8, langsung bersih saat `JSON.stringify()`, cocok dengan fungsi `structuredClone()`, dan kompatibel otomatis dengan `interface RingkasanTagihanDto` tanpa kata kunci `new` maupun prototype class!
   - Pakailah **`class`** secara selektif ketika object tersebut benar-benar membungkus **dependency injection** (controller, service, guard NestJS) atau membungkus **state privat `#private` bersama invariant bisnis** (`AkunDepositLayanan`).

Matriks berikut merangkum kapan memakai masing-masing konstruksi tipe TypeScript pada layanan NestJS sehari-hari:

| Konstruksi TypeScript | Eksis saat runtime Node.js? | Mendukung mutasi state privat `#`? | Kapan dipilih di arsitektur NestJS |
| :--- | :--- | :--- | :--- |
| `interface` | Tidak (hilang total saat strip) | Tidak | Kontrak bentuk DTO payload HTTP, port/abstraksi repository untuk DI |
| `type` alias | Tidak (hilang total saat strip) | Tidak | Union status (`'MENUNGGU' | 'LUNAS'`), tuple posisi, utility types (`Omit`, `Pick`) |
| `class` (`#private` + method) | Ya (constructor & prototype V8) | Ya (penuh di runtime) | Provider DI NestJS (`@Injectable()`), entity domain ber-invariant |
| Object literal + pure function | Ya (plain object ringan) | Tidak | Hasil agregasi kalkulator, response JSON DTO murni, pemetaan antar layer |

### Defensive copy pada array/koleksi internal class dan validasi constructor

Selain menjaga angka primitif di balik `#saldoSen`, encapsulation yang utuh di JavaScript/TypeScript juga harus melindungi array dan object bersarang yang disimpan di dalam class. Seperti telah Anda pelajari di modul sebelumnya, modifier `readonly riwayat: string[]` di TypeScript hanyalah penjaga di compile time! Bila getter di dalam class langsung mengembalikan referensi array privat `return this.#riwayat;`, pemanggil dari kode JavaScript atau lewat cast `as string[]` tetap bisa melakukan `.push('PALSU')` pada array internal objek tersebut. Sebagai gantinya, kembalikan salinan baru (`return [...this.#riwayat];`) atau gunakan wrapper baca-saja apabila riwayat memang sangat besar, sekaligus salin elemen input di constructor (`this.#riwayat = [...riwayatAwal];`) agar pemanggil tidak lagi memegang tali kendali menuju state dalam objek.

Perhatikan juga pilihan antara melempar error di dalam `constructor` vs menyediakan static factory method yang mengembalikan status valid/tidak atau menormalisasi data:

- Di **`constructor`**, lempar error hanya untuk pelanggaran invarian keras yang seharusnya tidak pernah terjadi dalam penggunaan internal yang benar (`RangeError` bila saldo awal negatif, `TypeError` bila tipe tidak sah). Constructor selalu harus menghasilkan objek siap pakai yang 100% valid — jangan pernah membiarkan objek setengah jadi lahir dengan status `"INVALID"` untuk menunggu pemanggilan `.init()` kedua!
- Di **static factory method** seperti `AkunDepositLayanan.buatStandar(...)`, Anda bisa memberi nama konstruksi yang jelas bagi domain bisnis, menyuntikkan nilai awal standar (seperti saldo awal Rp 100.000,00 dan label `'Reguler'`), sekaligus mencatat counter `#jumlahAkun` terenkapsulasi di satu tempat tunggal.

> [!NOTE]
> **Yang baru di versi berikutnya:** Dengan TypeScript 7 (`tsgo` native compiler maupun mode cek ketat baru) berpasangan Node.js 26, pola penulisan class yang memakai field eksplisit dan ECMAScript `#private` (serta decorator standar ES bila nanti dibutuhkan) menjadi jalur berkinerja tertinggi — zero transpiler lock-in, kompatibel penuh dengan type stripping langsung `node file.ts`, sekaligus terhindar dari jebakan visibilitas `private` semu saat kompilasi dihapus.

---

## Praktik

Pada direktori `kode/`, kita membangun proyek TypeScript 7 (`erasableSyntaxOnly: true` + `verbatimModuleSyntax: true`) yang menguji class terenkapsulasi `AkunDepositLayanan`, bukti runtime `Object.keys` terhadap `private` vs `#private`, validasi getter/setter, static factory, `interface` vs `type` alias, dan fungsi pembuat object literal murni.

File konfigurasi `kode/package.json`:

```json
{
  "name": "belajar-modul-07-oop1",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-oop.ts",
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
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

Implementasi lengkap pada `src/model-booking.ts`, program eksekusi `src/cli-oop.ts`, dan suite test `test/model-booking.test.ts`:

```typescript
// File: src/model-booking.ts
// interface: cocok untuk kontrak object yang bisa diperluas atau di-implement class
export interface RingkasanTagihanDto {
  readonly kodeBooking: string;
  readonly tenant: string;
  readonly totalSen: number;
}

// type alias: cocok untuk union, tuple, dan pemetaan tipe non-object
export type JenisTenant = 'salon-melati-rekaan' | 'studio-senja-rekaan';

const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  return `Rp ${rupiahFormatter.format(Math.round(nilaiSen / 100))}`;
}

// Class dengan field eksplisit (wajib pada mode erasableSyntaxOnly), getter/setter, dan #private
export class AkunDepositLayanan {
  static #jumlahAkun = 0;

  readonly kode: string;
  readonly tenant: JenisTenant;
  // modifier 'private' TypeScript hanya ada di compile time -> masih terlihat di Object.keys
  private labelCompileTime: string;
  // '#saldoSen' ECMAScript private sungguhan -> tersembunyi penuh di runtime Node.js
  #saldoSen: number;

  constructor(kode: string, tenant: JenisTenant, saldoAwalSen: number, label: string) {
    if (saldoAwalSen < 0) {
      throw new RangeError('Saldo awal tidak boleh negatif.');
    }
    this.kode = kode.trim().toUpperCase();
    this.tenant = tenant;
    this.labelCompileTime = label;
    this.#saldoSen = saldoAwalSen;
    AkunDepositLayanan.#jumlahAkun++;
  }

  static buatStandar(kode: string, tenant: JenisTenant): AkunDepositLayanan {
    return new AkunDepositLayanan(kode, tenant, 100_000_00, 'Reguler');
  }

  static get jumlahAkunDibuat(): number {
    return AkunDepositLayanan.#jumlahAkun;
  }

  get saldoSen(): number {
    return this.#saldoSen;
  }

  get label(): string {
    return this.labelCompileTime;
  }

  set label(nilaiBaru: string) {
    const bersih = nilaiBaru.trim();
    if (bersih.length === 0) {
      throw new Error('Label akun tidak boleh kosong.');
    }
    this.labelCompileTime = bersih;
  }

  topUp(tambahSen: number): void {
    if (!Number.isInteger(tambahSen) || tambahSen <= 0) {
      throw new RangeError('Nominal top-up harus integer sen positif.');
    }
    this.#saldoSen += tambahSen;
  }

  cobaPotongTagihan(tagihanSen: number): boolean {
    if (!Number.isInteger(tagihanSen) || tagihanSen <= 0) {
      return false;
    }
    if (this.#saldoSen < tagihanSen) {
      return false;
    }
    this.#saldoSen -= tagihanSen;
    return true;
  }

  keDto(kodeBooking: string): RingkasanTagihanDto {
    return {
      kodeBooking,
      tenant: this.tenant,
      totalSen: this.#saldoSen,
    };
  }
}

// Perbandingan object literal + pure function untuk DTO polos tanpa state internal tersembunyi
export function buatRingkasanTanpaClass(
  kodeBooking: string,
  tenant: JenisTenant,
  tarifDasarSen: number,
  diskonSen: number,
): RingkasanTagihanDto {
  const finalSen = Math.max(0, tarifDasarSen - diskonSen);
  return { kodeBooking, tenant, totalSen: finalSen };
}
```

```typescript
// File: src/cli-oop.ts
import {
  AkunDepositLayanan,
  buatRingkasanTanpaClass,
  formatRupiahDariSen,
} from './model-booking.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — OOP 1 TypeScript ===');

const akun = AkunDepositLayanan.buatStandar('dep-mlt-01', 'salon-melati-rekaan');
akun.topUp(150_000_00);
const gagalOver = akun.cobaPotongTagihan(400_000_00);
const potongSah = akun.cobaPotongTagihan(125_000_00);
akun.label = 'Member VIP';

console.log(
  `Akun=${akun.kode} label='${akun.label}' saldo=${formatRupiahDariSen(akun.saldoSen)} | over=${gagalOver}, sah=${potongSah}`,
);

// Buktikan 'private' TS ada di Object.keys(obj) saat runtime, sedangkan '#saldoSen' tidak ada!
const propertiTerlihat = Object.keys(akun);
console.log(
  `Object.keys: memuat labelCompileTime=${propertiTerlihat.includes('labelCompileTime')}, memuat #saldoSen=${propertiTerlihat.includes('#saldoSen')}`,
);
console.log(`Static totalAkun=${AkunDepositLayanan.jumlahAkunDibuat}`);

const dtoPolos = buatRingkasanTanpaClass('BK-SNJ-01', 'studio-senja-rekaan', 500_000_00, 50_000_00);
console.log(`Object literal DTO=${dtoPolos.kodeBooking} (${dtoPolos.tenant}): ${formatRupiahDariSen(dtoPolos.totalSen)}`);
```

```typescript
// File: test/model-booking.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AkunDepositLayanan,
  buatRingkasanTanpaClass,
} from '../src/model-booking.ts';

describe('model-booking Modul 07', () => {
  it('menjaga invarian saldo lewat #private field dan menolak overdraw', () => {
    const akun = new AkunDepositLayanan('A-1', 'salon-melati-rekaan', 50_000_00, 'Dasar');
    assert.equal(akun.cobaPotongTagihan(60_000_00), false);
    akun.topUp(25_000_00);
    assert.equal(akun.cobaPotongTagihan(60_000_00), true);
    assert.equal(akun.saldoSen, 15_000_00);
  });

  it('setter label menolak string kosong dan private TS tetap enumerable vs #private', () => {
    const akun = AkunDepositLayanan.buatStandar('B-2', 'studio-senja-rekaan');
    assert.throws(() => {
      akun.label = '   ';
    }, Error);
    const keys = Object.keys(akun);
    assert.equal(keys.includes('labelCompileTime'), true);
    assert.equal(keys.includes('#saldoSen'), false);
  });

  it('buatRingkasanTanpaClass menghasilkan DTO plain object yang bersih', () => {
    const dto = buatRingkasanTanpaClass('BK-01', 'salon-melati-rekaan', 200_000_00, 25_000_00);
    assert.deepEqual(dto, {
      kodeBooking: 'BK-01',
      tenant: 'salon-melati-rekaan',
      totalSen: 175_000_00,
    });
  });
});
```

Saat menjalankan `node .\kode\src\cli-oop.ts` (atau memeriksa seluruh suite melalui `pwsh -NoProfile -File .\kode\uji.ps1`), output persis yang tercetak adalah:

```text
=== salon-melati-rekaan & studio-senja-rekaan — OOP 1 TypeScript ===
Akun=DEP-MLT-01 label='Member VIP' saldo=Rp 125.000 | over=false, sah=true
Object.keys: memuat labelCompileTime=true, memuat #saldoSen=false
Static totalAkun=1
Object literal DTO=BK-SNJ-01 (studio-senja-rekaan): Rp 450.000
```

Bisa Anda amati langsung dari baris kedua output di atas: walaupun `labelCompileTime` bertanda `private` di TypeScript, ia tetap muncul dalam `Object.keys(akun)` (`true`) ketika aplikasi berjalan di Node.js, sedangkan `#saldoSen` benar-benar terkunci di luar jangkauan objek publik (`false`). Sementara itu `buatRingkasanTanpaClass` menciptakan DTO object literal yang langsung lolos kontrak `RingkasanTagihanDto` tanpa deklarasi class tambahan.

Perhatikan pula proteksi angka uang di dalam `topUp` dan `cobaPotongTagihan`: kedua method tersebut memeriksa `Number.isInteger(...)` secara eksplisit sebelum mengubah `#saldoSen`. Penjagaan kecil di batas method enkapsulasi ini memastikan tidak ada penelepon yang tanpa sengaja mengirimkan nominal desimal `100.5` akibat pembagian float ke dalam field integer `sen`, sehingga integritas pembukuan minor unit tetap bertahan konsisten sepanjang siklus hidup aplikasi.

---

## Konvensi & best practice production

1. **Gunakan ECMAScript `#private` (bukan sekadar keyword `private` TypeScript) untuk field state sensitif di class yang punya invariant bisnis.** Selain mencegah serialisasi tidak sengaja via `JSON.stringify`, field `#` juga kebal diakses oleh kode JavaScript tak bertipe.
2. **Jangan membuat class apabila data hanya berupa DTO transfer tanpa perilaku ber-invariant.** Di NestJS, pakai `interface` dan fungsi pembuat object literal polos untuk DTO output maupun mapping antar layer agar cepat dan kompatibel penuh dengan serializer HTTP JSON.
3. **Tetapkan field `readonly` pada dependency hasil injeksi serta kode identitas entitas**, dan nyatakan field secara eksplisit apabila kode ditujukan untuk dijalankan via Node.js native type stripping (`erasableSyntaxOnly: true`).
4. **Gunakan `interface` untuk bentuk kontrak objek dan `type` alias untuk union, tuple, serta utility types.** Konsistensi ini memudahkan ekstensi dan mempertahankan pesan error kompilasi yang ringkas.
5. **Lindungi static state memakai `static #nama` + getter `static get ...` atau hindari static state mutable sama sekali di server web.** Semua statistik atau pembatas transaksi bersama lintas container harus berada di Redis/PostgreSQL, bukan properti `static` proses tunggal.

---

## Kesalahan umum (anti-pattern)

1. **Mengira keyword `private` TypeScript menyembunyikan secret, password hash, atau token di objek saat di-serialize ke JSON.** Karena modifier `private` TypeScript dihapus saat kompilasi ke JavaScript, `return userObj;` di controller langsung memuntahkan properti `passwordHash` ke response HTTP! Selalu petakan keluar memakai DTO eksplisit atau lindungi state privat dengan `#private`.

```typescript
// Pseudo-code (salah — property 'private' TS tetap ikut di-serialize oleh JSON.stringify!)
class AkunLama {
  private pinRahasia: string = '123456';
}
JSON.stringify(new AkunLama()); // Mengeluarkan '{"pinRahasia":"123456"}' !
```

2. **Menyalahgunakan class di TypeScript hanya sebagai wadah fungsi utility statis (`class StringUtils { static format(...) {} }`).** Di TypeScript/ES Module, cukup ekspor function top-level (`export function formatRupiahDariSen(...)`) yang langsung tree-shakable dan bebas boilerplate class kontainer kosong.
3. **Memakai parameter properties pada proyek atau package yang ditargetkan berjalan lewat Node.js native type stripping (`erasableSyntaxOnly: true`).** Fitur tersebut memerlukan langkah transpilasi tambahan sehingga akan memicu error compiler TS5107/syntax error di Node.js 26 langsung.

```typescript
// Pseudo-code (salah bila tsconfig memakai erasableSyntaxOnly: true)
class LayananTs {
  constructor(private readonly nama: string) {}
}
```

4. **Kehilangan konteks `this` saat melewatkan method class sebagai callback polos (`daftar.map(akun.potong)`).** Karena `this` pada method JavaScript biasa bergantung pada cara pemanggilannya, melepas method tanpa arrow wrapper `x => akun.potong(x)` atau `.bind(akun)` membuat `this` menjadi `undefined` di strict mode! Akibatnya di runtime Node.js muncul error `TypeError: Cannot read private member #saldoSen from an object whose class did not declare it`.
5. **Menginisialisasi properti `class` secara opsional dengan non-null assertion `!` (`kode!: string;`) tanpa menjamin nilainya di constructor.** Operator `!` mematikan peringatan compiler `strictPropertyInitialization`, memindahkan risiko bug property kosong `undefined` dari tahap kompilasi langsung menjadi crash di production. Selalu isi semua field di constructor atau beri nilai default eksplisit.

---

## Di dunia nyata

Dalam backend NestJS yang melayani **salon-melati-rekaan** dan **studio-senja-rekaan**, tim engineering memisahkan dua kategori tipe data dengan tegas: di batas HTTP controller dan response database, ratusan objek transfer data (payload konfirmasi booking, slip tagihan `RingkasanTagihanDto`, ringkasan slot jadwal) ditulis cukup sebagai `interface` + `type` alias union dan diciptakan langsung lewat object literal tanpa instansiasi `class` yang membebani serialisasi JSON.

Sebaliknya, ketika logika berhadapan dengan state beraturan ketat seperti `AkunDepositLayanan` (validasi saldo deposit member, pemotongan cicilan sesi, pencatatan top-up non-negatif) atau class provider NestJS (`BookingService`, `PaymentGateway`), model dibangun sebagai `class` ber-field eksplisit dan state `#private` ECMAScript sehingga batas invariant bisnis terjaga ketat baik di compile time TypeScript 7 maupun di runtime Node.js 26. Pemetaan dari entity `#private` keluar batas service selalu melalui method terkurasi seperti `.keDto(kodeBooking)` yang merakit object literal bersih sesuai kontrak `interface RingkasanTagihanDto` — memastikan field internal, log audit privat, maupun nilai sementara kalkulator tidak pernah menyelinap masuk ke JSON payload HTTP client.

Kebiasaan tegas ini juga mempercepat penulisan unit test di pipeline CI/CD Node.js: seluruh domain model dapat diinstansiasi dan diverifikasi langsung dengan `node --test` dalam milidetik tanpa perlu mem-boot modul DI framework penuh hanya untuk menguji aturan pengurangan saldo atau batas top-up. Pada skala tim yang berkembang, garis pemisah jelas antara DTO polos dengan class domain ber-state `#private` mencegah regresi mutasi tidak sengaja di seluruh codebase NestJS lintas layanan.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk domain **salon-melati-rekaan** dan **studio-senja-rekaan**, kemudian verifikasi dengan `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Class, explicit fields, validasi constructor, dan static counter

Buat modul `solusi/latihan-1/paket-studio.ts` beserta test `paket-studio.test.ts` berisi class `PaketStudio` dengan field `readonly kode`, `readonly durasiMenit`, serta `static #totalPaket` yang otomatis bertambah tiap instance sukses dibuat sambil melempar `RangeError` apabila `durasiMenit <= 0`.

- *Kriteria selesai:* Lulus `tsc --noEmit` ketat dan `node --test`, termasuk mengetes `assert.throws(..., RangeError)`.

### Latihan 2 · Perbandingan #private ECMAScript vs private TypeScript

Buat modul `solusi/latihan-2/src/enkapsulasi-saldo.ts` beserta unit testnya untuk class `DompetSalon` dengan `#saldoSen` (ECMAScript hard private) dan `private catatanCompileTime`, dilengkapi getter/setter yang menolak catatan kosong.

- *Kriteria selesai:* Test memverifikasi `Object.keys(d).includes('catatanCompileTime') === true` sedangkan `#saldoSen` bernilai `false`, serta `d.catatan = '  '` melempar `Error`.

### Latihan 3 · Interface, type alias union, dan object literal DTO

Buat modul `solusi/latihan-3/src/kontrak-dto.ts` menggunakan `type KategoriLayanan = 'RAMBUT' | 'AUDIO'` dan `interface ItemInvoice`, plus fungsi `hitungTotalItem(daftar: readonly ItemInvoice[])` tanpa memakai class.

- *Kriteria selesai:* Array dua object literal lolos typecheck dan dijumlahkan tepat `500_000_00`.

### Latihan 4 · Validator CLI class AkunCli ber-exit code 2

Buat modul CLI `solusi/latihan-4/src/dompet-cli.ts` berisi class `AkunCli` yang memvalidasi kode tidak kosong dan `saldoAwalSen` integer `>= 0` (aman diimpor test tanpa langsung memanggil `process.exit`). Saat dijalankan sebagai CLI utama dengan saldo invalid, keluar dengan kode status `2`.

- *Kriteria selesai:* Menjalankan `node .\solusi\latihan-4\src\dompet-cli.ts 'MLT-99' '250000'` mencetak `AKUN_SAH kode=MLT-99 saldoSen=250000`, dan saldo `'-100'` keluar dengan exit code `2`.

---

## Ringkasan

- Gunakan **deklarasi field eksplisit** dan **`readonly`** pada class TypeScript agar kompatibel penuh dengan compiler `erasableSyntaxOnly` serta type stripping Node.js 26 (simpan parameter properties hanya untuk codebase NestJS yang melewati transform compiler).
- Pakai **ECMAScript `#private`** (`#saldoSen`) untuk benar-benar menyembunyikan state sensitif di runtime V8 dari `Object.keys` maupun `JSON.stringify`, bukan hanya keyword `private` TypeScript.
- Manfaatkan **`get` / `set`** untuk validasi invariant dan **`static #field` / factory** untuk konstanta maupun pembentukan objek yang terkontrol.
- Pilih **`interface`** untuk kontrak object dan class, **`type` alias** untuk union/tuple/utility types, serta **object literal + pure function** untuk DTO tanpa state daripada membungkus semua struktur data ke dalam class.

---

## Referensi resmi

- [Classes — TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/2/classes.html)
- [Private Elements (`#private`) — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Classes/Private_properties)
- [TypeScript 5.8 `erasableSyntaxOnly` & Node.js Type Stripping](https://www.typescriptlang.org/tsconfig/#erasableSyntaxOnly)
- [Everyday Types: Interfaces vs Type Aliases (TypeScript Docs)](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#differences-between-type-aliases-and-interfaces)
- [Node.js Running TypeScript Natively](https://nodejs.org/api/typescript.html)

---

← [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) →
