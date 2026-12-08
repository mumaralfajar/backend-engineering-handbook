<!-- status:draft -->
# Modul 08 · OOP 2: inheritance, polymorphism & interface

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Menerapkan [inheritance](../../../05-lampiran/glosarium.md#inheritance) di TypeScript memakai `extends`, `super(...)`, dan modifier [method overriding](../../../05-lampiran/glosarium.md#method-overriding) `override` pada sistem layanan **salon-melati-rekaan** serta **studio-senja-rekaan**.
2. Membedakan peran `abstract class` berbanding `implements interface` secara tepat sesuai kebutuhan kontrak arsitektur NestJS.
3. Memanfaatkan kekuatan [structural typing](../../../05-lampiran/glosarium.md#structural-typing) (duck typing) TypeScript di mana plain object literal dapat langsung memenuhi kontrak `interface` tanpa perlu `implements` eksplisit.
4. Menyusun [mixin](../../../05-lampiran/glosarium.md#mixin) class berjenis aman sebagai alternatif fleksibel terhadap pewarisan class berjenjang panjang.
5. Mengutamakan [polymorphism](../../../05-lampiran/glosarium.md#polymorphism) berbasis [composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance) untuk menghasilkan service backend yang mudah diuji tanpa mocking berat.

---

## Konsep

Saat mengelola logika perhitungan tarif untuk beragam jenis cabang seperti **salon-melati-rekaan** (tarif per jam plus biaya bahan perawatan) dan **studio-senja-rekaan** (diskon blok sewa tiga jam atau lebih), kita menghadapi dilema desain yang sering dijumpai di aplikasi NestJS: bagaimana membagi perilaku bersama secara bersih tanpa terjebak rantai pewarisan berlapis seperti `LayananDasar -> LayananStudio -> LayananStudioDiskon -> LayananStudioDiskonDenganAudit`.

Tidak seperti C# maupun Java yang bertumpu pada **nominal typing** (dua tipe hanya kompatibel bila secara eksplisit menyebut `class A : IKarakter` atau `implements`), TypeScript menganut **structural typing**: selama sebuah objek memiliki bentuk properti dan signature method yang dibutuhkan interface, TypeScript menganggapnya sah! Ditambah dengan kemampuan JavaScript memperlakukan `class` sebagai ekspresi nilai kelas satu (first-class expression), TypeScript menawarkan kombinasi **abstract class**, **duck typing**, **typed mixins**, dan **composition** yang sangat ringkas dan ramah terhadap Node.js 26.

### Analogi domain di salon-melati-rekaan dan studio-senja-rekaan

Bayangkan desain sistem kasir terpadu untuk kedua tenant tersebut:

- **`LayananDasar` (`abstract class`)** ibarat draf SOP dasar kasir yang sudah mengatur kode cabang dan tarif per jam (`kode`, `tarifDasarSen`, `ringkas()`), sambil mewajibkan tiap cabang menentukan rumus kalkulasi tarifnya sendiri (`abstract hitungTarifSen(durasiJam)`).
- **`StrategiDiskon` (`interface` & duck typing)** ibarat aturan promo fleksibel: bisa hadir berupa class resmi (`class DiskonPersenTetap implements StrategiDiskon`), maupun cukup berupa satu lembar aturan object literal polos `const promoAkhirPekan: StrategiDiskon = { nama: '...', hitungPotonganSen(...) { ... } }` — kasir tidak peduli apakah ia dicetak dari pabrik `class` atau ditulis sebagai object biasa selama bentuk method-nya persis sesuai kontrak.
- **`denganJejakAudit(LayananStudio)` (`mixin`)** ibarat tempelan stempel audit modular yang dapat ditempelkan ke jenis layanan apa pun tanpa harus memecah pohon keturunan `LayananDasar` menjadi dua cabang terpisah berulang.
- **`KalkulatorTagihan` (composition)** ibarat meja kasir akhir yang memegang colokan untuk `StrategiDiskon` dan `PencatatLog` secara terpisah, sehingga mengganti promo akhir pekan menjadi promo member 10% cukup menukar argumen constructor tanpa menyentuh kelas induk layanan sedikit pun.

### Extends, super, dan modifier override

Pewarisan class di JavaScript/TypeScript menggunakan `extends` di atas rantai prototype engine V8:

1. **`super(...)` wajib sebelum `this`**: di dalam constructor subclass (`LayananSalon`), Anda wajib memanggil `super(kode, tarifDasarSen)` sebelum mengakses atau menetapkan properti lewat `this` (jika tidak, runtime JS melempar `ReferenceError: Must call super constructor in derived class before accessing 'this'`). Di engine V8, `class B extends A` merangkai dua lapis rantai prototype: `B.prototype` mewarisi `A.prototype` untuk method instance, sementara konstruktor `B` sendiri mewarisi konstruktor `A` untuk pewarisan static methods!
2. **Modifier `override` TypeScript**: sejak TypeScript 4.3 hingga TypeScript 7, selalu pasang kata kunci `override` di depan method anak (`override hitungTarifSen(durasiJam: number): number`). Ketika suatu hari pengembang lain me-rename method `hitungTarifSen` di `LayananDasar` menjadi `hitungTotalSen`, compiler `tsc --noEmit` langsung memberi error tepat pada subclass `LayananSalon` yang menjadi yatim — apalagi bila proyek menyalakan flag `"noImplicitOverride": true`! Selain itu, `override` dihapus bersih oleh type stripping Node.js 26 sehingga lolos mulus mode `"erasableSyntaxOnly": true`.
3. **Berbagi di satu rantai prototype**: pemanggilan `this.hitungTarifSen(durasiJam)` di dalam method concrete induk `ringkas()` otomatis memanggil implementasi milik subclass aktual saat runtime (dynamic polymorphism).

### Abstract class dan implements interface

Memahami batas antara `abstract class` dan `interface` menentukan seberapa bersih kode Anda saat TypeScript di-strip menjadi JavaScript:

| Aspek penting | `abstract class` (`LayananDasar`) | `interface` (`StrategiDiskon`, `PencatatLog`) |
| :--- | :--- | :--- |
| Eksistensi runtime Node.js | **Ada** (tersisa sebagai fungsi constructor JS; hanya keyword `abstract` yang dihapus) | **Tidak ada sama sekali** (dihapus 100% saat kompilasi/type stripping!) |
| Mendukung `instanceof` runtime? | Ya (`obj instanceof LayananDasar === true`) | **Tidak!** (`obj instanceof StrategiDiskon` adalah compile & syntax error) |
| State field & constructor | Bisa menyimpan field `readonly`, `#private`, dan logika constructor bersama | Hanya kontrak bentuk statis; tidak ada state maupun constructor |
| Dukungan NestJS DI token | Bisa dipakai langsung sebagai class token DI (`@Injectable()` / provider class) | Tidak bisa langsung di-inject tanpa `@Inject('TOKEN')` string/Symbol! |

Catatan mengenai NestJS Dependency Injection tersebut amat berharga: karena `interface` TypeScript menghilang total di runtime JavaScript saat NestJS menjalankan refleksi metadata DI (`design:paramtypes` maupun penyedia provider kelas), Anda sering menjumpai **abstract class dipakai sebagai port/token DI** di proyek NestJS (`abstract class DiskonRepository { abstract cari(): ... }`) daripada `interface` murni apabila tim ingin menghindari penulisan decorator `@Inject(DISKON_TOKEN)` berulang kali! Memakai `abstract class` sebagai kontrak port memberi dua keuntungan sekaligus: eksis sebagai token class konkret untuk container NestJS tanpa token string rawan salah ketik, sekaligus mengizinkan implementasi mock atau object literal bertipe cocok mengisi test via duck typing structural TypeScript.

### Structural typing (duck typing) di TypeScript

Salah satu keunggulan paling produktif dari TypeScript dibandingkan C# dan Java adalah **[structural typing](../../../05-lampiran/glosarium.md#structural-typing)** (sering dijuluki duck typing): "jika ia berjalan seperti bebek dan bersuara seperti bebek, maka TypeScript menganggapnya bebek".

Perhatikan dampaknya pada `KalkulatorTagihan(diskon: StrategiDiskon, logger: PencatatLog)`:

- Anda **boleh** menulis `class DiskonPersenTetap implements StrategiDiskon` ketika ingin memanfaatkan class (misalnya memiliki state konfigurasi `persen` atau perlu didaftarkan sebagai provider NestJS). Kata kunci `implements` bertindak sebagai pengaman compile-time bahwa class tidak lupa mengimplementasikan satu member kontrak pun.
- Anda **juga boleh** langsung menyodorkan plain object literal `promoAkhirPekan` maupun logger anonim `{ catat: (pesan) => logs.push(pesan) }` tanpa `class`, tanpa `new`, dan tanpa kata kunci `implements`! Karena struktur properti `nama` dan method `hitungPotonganSen(subtotalSen: number): number` cocok penuh secara struktural, TypeScript menerimanya 100% bertipe aman! Ini membuat penulisan unit test di `node --test` sangat ringkas tanpa boilerplate puluhan class stub palsu.

Hal penting yang perlu dipahami saat memakai structural typing adalah **excess property checking** pada object literal segar: jika Anda langsung melewatkan object literal `{ nama: 'Promo', promoRahasia: true, hitungPotonganSen(...) {} }` langsung ke parameter bertipe `StrategiDiskon`, compiler menolak properti berlebih `promoRahasia` untuk menangkap salah ketik nama properti secara dini. Sebaliknya, jika object itu disimpan ke variabel `const objek = { ... }` terlebih dahulu sebelum dikirim ke fungsi yang menerima `StrategiDiskon`, structural typing mengizinkan variabel tersebut masuk selama semua member wajib `StrategiDiskon` terpenuhi.

> [!WARNING]
> **Jebakan:** Karena structural typing mencocokkan bentuk tanpa peduli asal tipe, dua `interface` yang kebetulan berstruktur identik — misalnya `interface IdBooking { nilai: string }` dan `interface IdTenant { nilai: string }` — dapat saling tertukar tanpa peringatan compiler! Saat perlu mencegah tertukarnya dua string identitas berbeda pada layer domain kritis, tambahkan properti literal pembeda (branding / tagged union seperti `readonly jenis: 'BOOKING'`) agar kontrak tetap unik di mata type checker.

### Polymorphism dan Mixin pattern

JavaScript hanya mengizinkan pewarisan satu induk (`class A extends B`), namun kadang Anda ingin menambahkan kemampuan lintas-fungsionalitas (seperti audit logging atau timestamping) ke beberapa class berbeda tanpa menduplikasi method atau memaksakan induk seragam. Di sinilah pola **[mixin](../../../05-lampiran/glosarium.md#mixin)** TypeScript bersinar: sebuah fungsi generic yang menerima class constructor induk lalu mengembalikan class anonim baru yang mewarisi induk tersebut:

```typescript
export type Konstruktor<T = object> = new (...args: any[]) => T;

export function denganJejakAudit<TBase extends Konstruktor>(Base: TBase) {
  return class extends Base {
    readonly versiAudit = 'v1';

    formatAudit(aksi: string): string {
      return `[AUDIT:${this.versiAudit}] ${aksi}`;
    }
  };
}

export class LayananStudioBeraudit extends denganJejakAudit(LayananStudio) {}
```

Ada dua aturan teknis penting agar mixin bekerja mulus pada TypeScript `strict: true` dan `erasableSyntaxOnly: true`:

1. **Signature `Konstruktor`**: wajib memakai rest parameter `new (...args: any[]) => T` (aturan resmi compiler TypeScript TS2545 mengharuskan `any[]` di tipe konstruktor mixin, bukan `unknown[]`, karena subclass dapat menerima parameter constructor spesifik seperti `(kode, tarif)` yang lebih sempit). Anda dapat menjaga ketenangan linter proyek dengan catatan komentar lokal yang tepat sasaran.
2. **Kompatibilitas runtime Node.js 26**: perhatikan bahwa di dalam kelas hasil mixin `class extends Base`, kita tetap menulis field eksplisit `readonly versiAudit = 'v1'` dan meneruskan seluruh argumen constructor induk otomatis tanpa menambah parameter property TypeScript, sehingga file `.ts` langsung berjalan via type stripping native Node.js 26!

### Composition over inheritance di arsitektur NestJS & discriminated union sebagai alternatif tertutup

Sekalipun mixin lebih lentur dibanding pewarisan bertingkat konvensional, menyusun aplikasi besar dengan bertumpuk-tumpuk mixin juga dapat menyulitkan pelacakan tipe error dan urutan eksekusi constructor saat proyek tumbuh besar. Dalam ekosistem NestJS, standar emas yang paling tangguh tetaplah **[composition over inheritance](../../../05-lampiran/glosarium.md#composition-over-inheritance)**:

- Buat komponen-komponen kecil terisolasi yang masing-masing bertanggung jawab atas satu hal (**Single Responsibility**): `StrategiDiskon` menghitung potongan, `PencatatLog` merekam histori.
- Satukan keduanya ke dalam class koordinator `KalkulatorTagihan` lewat constructor injection (`constructor(diskon: StrategiDiskon, logger: PencatatLog)`).
- Tidak ada ketergantungan tersembunyi pada state `protected` induk, tidak ada bentrok nama method antara dua cabang pewarisan, dan setiap komponen dapat ditukar maupun diuji terpisah di unit test dengan kecepatan sub-milidetik.

Selain itu, kapan TypeScript lebih memilih **discriminated union** (`type MetodePromo = { jenis: 'PERSEN'; persen: number } | { jenis: 'FLAT'; nominalSen: number }`) ketimbang hierarki pewarisan `abstract class`? Jika himpunan varian data bersifat tertutup, berumur pendek di JSON, serta sering ditambah operasinya di berbagai modul tanpa butuh state privat — mirip `sealed interface` di Java — maka **discriminated union + switch exhaustive** jauh lebih ringan dan idiomatik di TypeScript. Sebaliknya, bila variasi perilaku perlu terbuka terus-menerus untuk plugin atau strategi pihak luar tanpa mengubah kode inti kasir, kombinasi **`interface` + composition** unggul mutlak.

Tabel keputusan berikut meringkas keempat pendekatan polimorfisme dan komposisi pada runtime TypeScript 7 dan NestJS:

| Pendekatan TypeScript | Eksis saat runtime V8? | Cocok untuk payload JSON murni? | Dukungan DI token NestJS langsung | Kapan dipilih di layanan NestJS |
| :--- | :--- | :--- | :--- | :--- |
| `interface` + Duck Typing / Composition | Dihapus saat strip | Sangat cocok | Perlu `@Inject(TOKEN)` | Kontrak port repository, strategy promo, mock unit test 1-baris |
| `abstract class` + `extends` / `override` | Ya (constructor & prototype) | Kurang cocok | Ya (token class langsung) | Base port DI NestJS tanpa token string, template 1-level |
| Typed `Mixin` (`class extends Base`) | Ya (rantai prototype ganda) | Tidak | Jarang langsung di-DI | Menambah helper cross-cutting ringan (`denganJejakAudit`) secara modular |
| Discriminated Union (`switch` exhaustive) | Tipe dihapus; cek field `jenis` | Terbaik | Tidak relevan | Varian pesan, event domain, atau status tertutup mirip `sealed` Java |

Dari sisi performa runtime V8: saat loop kasir memanggil method `layanan.hitungTarifSen(...)` pada daftar array polimorfik berisi campuran `LayananSalon` dan `LayananStudio`, inline cache V8 bekerja efektif selama jumlah variasi class-nya sedikit (monomorphic/polymorphic cache dengan <= 4 shapes) dan bentuk field objek konsisten sejak constructor selesai diinisialisasi. Karena itu selalu hindari menambah atau menghapus properti objek secara acak sesudah konstruksi agar inline cache V8 tidak turun ke mode lookup lambat (megamorphic).

> [!IMPORTANT]
> **Di production:** Gunakan pewarisan `extends` secara selektif hanya bila terdapat hubungan hirarki alami berkapasitas dangkal (1 level dari `abstract class`) atau saat meng-extend helper library bawaan framework (seperti custom exception/error). Untuk seluruh alur bisnis controller -> service -> repository -> adapter pihak ketiga di NestJS, selalu susun aplikasi lewat **composition & dependency injection** berbasis interface atau abstract token.

> [!NOTE]
> **Yang baru di versi berikutnya:** Kombinasi TypeScript 7 dan ES2024–ES2025 di Node.js 26 menjadikan modifier `override` serta mixin berbasis ECMAScript class expressions 100% zero-overhead saat eksekusi type stripping. Fitur-fitur lama TypeScript seperti `abstract` pada method/class, `implements`, dan `override` seluruhnya dapat dibuang murni di tingkat leksikal tanpa menghasilkan kode polyfill tambahan di runtime V8.

---

## Praktik

Pada direktori `kode/`, kita membangun simulasi lengkap domain **salon-melati-rekaan** dan **studio-senja-rekaan** pada mode ketat TypeScript 7 (`strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`).

File konfigurasi `kode/package.json`:

```json
{
  "name": "belajar-modul-08-oop2",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-oop2.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

File konfigurasi `kode/tsconfig.json`:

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

Implementasi lengkap domain model `src/polimorfisme-layanan.ts`, entry point `src/cli-oop2.ts`, dan unit test `test/polimorfisme-layanan.test.ts`:

```typescript
// File: src/polimorfisme-layanan.ts
const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  return `Rp ${rupiahFormatter.format(Math.round(nilaiSen / 100))}`;
}

export interface StrategiDiskon {
  readonly nama: string;
  hitungPotonganSen(subtotalSen: number): number;
}

export interface PencatatLog {
  catat(pesan: string): void;
}

// 1. Abstract class + extends + super + method overriding
export abstract class LayananDasar {
  readonly kode: string;
  readonly tarifDasarSen: number;

  constructor(kode: string, tarifDasarSen: number) {
    this.kode = kode.trim().toUpperCase();
    this.tarifDasarSen = tarifDasarSen;
  }

  abstract hitungTarifSen(durasiJam: number): number;

  ringkas(durasiJam: number): string {
    return `${this.kode}: ${formatRupiahDariSen(this.hitungTarifSen(durasiJam))}`;
  }
}

export class LayananSalon extends LayananDasar {
  readonly biayaBahanSen: number;

  constructor(kode: string, tarifDasarSen: number, biayaBahanSen: number) {
    super(kode, tarifDasarSen);
    this.biayaBahanSen = biayaBahanSen;
  }

  override hitungTarifSen(durasiJam: number): number {
    return this.tarifDasarSen * durasiJam + this.biayaBahanSen;
  }
}

export class LayananStudio extends LayananDasar {
  constructor(kode: string, tarifDasarSen: number) {
    super(kode, tarifDasarSen);
  }

  override hitungTarifSen(durasiJam: number): number {
    // Diskon blok waktu bila menyewa >= 3 jam
    const mentah = this.tarifDasarSen * durasiJam;
    return durasiJam >= 3 ? Math.round(mentah * 0.9) : mentah;
  }
}

// 2. Class resmi memakai 'implements' vs duck typing via object literal polos
export class DiskonPersenTetap implements StrategiDiskon {
  readonly nama: string;
  readonly persen: number;

  constructor(nama: string, persen: number) {
    this.nama = nama;
    this.persen = persen;
  }

  hitungPotonganSen(subtotalSen: number): number {
    return Math.round((subtotalSen * this.persen) / 100);
  }
}

// Duck typing / structural typing: object literal ini langsung cocok tipe StrategiDiskon tanpa 'implements'!
export const promoAkhirPekan: StrategiDiskon = {
  nama: 'Promo-Akhir-Pekan',
  hitungPotonganSen(subtotalSen: number): number {
    return subtotalSen >= 300_000_00 ? 50_000_00 : 0;
  },
};

// 3. Mixin berjenis aman untuk menyisipkan kemampuan audit tanpa inheritance dalam
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Konstruktor<T = object> = new (...args: any[]) => T;

export function denganJejakAudit<TBase extends Konstruktor>(Base: TBase) {
  return class extends Base {
    readonly versiAudit = 'v1';

    formatAudit(aksi: string): string {
      return `[AUDIT:${this.versiAudit}] ${aksi}`;
    }
  };
}

export class LayananStudioBeraudit extends denganJejakAudit(LayananStudio) {}

// 4. Composition over inheritance: KalkulatorTagihan merakit interface strategi + logger
export class KalkulatorTagihan {
  readonly diskon: StrategiDiskon;
  readonly logger: PencatatLog;

  constructor(diskon: StrategiDiskon, logger: PencatatLog) {
    this.diskon = diskon;
    this.logger = logger;
  }

  hitungFinalSen(layanan: LayananDasar, durasiJam: number): number {
    const kotor = layanan.hitungTarifSen(durasiJam);
    const potongan = this.diskon.hitungPotonganSen(kotor);
    const final = Math.max(0, kotor - potongan);
    this.logger.catat(`${layanan.kode}|${this.diskon.nama}|${final}`);
    return final;
  }
}
```

```typescript
// File: src/cli-oop2.ts
import {
  DiskonPersenTetap,
  formatRupiahDariSen,
  KalkulatorTagihan,
  LayananSalon,
  LayananStudioBeraudit,
  promoAkhirPekan,
  type LayananDasar,
  type PencatatLog,
} from './polimorfisme-layanan.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — OOP 2 TypeScript ===');

// 1. Polymorphism + Mixin extends
const studioAudit = new LayananStudioBeraudit('SNJ-REKAM', 200_000_00);
const daftar: readonly LayananDasar[] = [
  new LayananSalon('MLT-SPA', 150_000_00, 35_000_00),
  studioAudit,
];
for (const item of daftar) {
  console.log(`Polimorfik ${item.ringkas(3)}`);
}
console.log(`Mixin audit=${studioAudit.formatAudit(studioAudit.kode)}`);

// 2. Structural typing (duck typing) vs implements class + Composition
const catatan: string[] = [];
const logMemori: PencatatLog = {
  catat(pesan: string) {
    catatan.push(pesan);
  },
};

const tagihanDuck = new KalkulatorTagihan(promoAkhirPekan, logMemori);
const hasilPromoDuck = tagihanDuck.hitungFinalSen(daftar[0], 2);

const tagihanKelas = new KalkulatorTagihan(new DiskonPersenTetap('Member-10%', 10), logMemori);
const hasilMember = tagihanKelas.hitungFinalSen(studioAudit, 3);

console.log(
  `Structural duck=${formatRupiahDariSen(hasilPromoDuck)} | Implements class=${formatRupiahDariSen(hasilMember)} | Log=${catatan.join(' ; ')}`,
);
```

```typescript
// File: test/polimorfisme-layanan.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DiskonPersenTetap,
  KalkulatorTagihan,
  LayananSalon,
  LayananStudio,
  LayananStudioBeraudit,
  promoAkhirPekan,
} from '../src/polimorfisme-layanan.ts';

describe('polimorfisme-layanan Modul 08', () => {
  it('abstract class dan overriding menghitung tarif masing-masing cabang', () => {
    const salon = new LayananSalon('MLT-01', 100_000_00, 20_000_00);
    const studio = new LayananStudio('SNJ-01', 200_000_00);
    assert.equal(salon.hitungTarifSen(2), 220_000_00);
    assert.equal(studio.hitungTarifSen(3), 540_000_00);
  });

  it('mixin menambahkan method audit sambil menjaga perilaku base class', () => {
    const s = new LayananStudioBeraudit('SNJ-MIX', 100_000_00);
    assert.equal(s.hitungTarifSen(2), 200_000_00);
    assert.equal(s.formatAudit('OK'), '[AUDIT:v1] OK');
  });

  it('structural typing menerima plain object literal dan class implements seragam', () => {
    const logs: string[] = [];
    const logger = { catat: (m: string) => logs.push(m) };
    const salon = new LayananSalon('MLT-02', 200_000_00, 0);

    const kDuck = new KalkulatorTagihan(promoAkhirPekan, logger);
    assert.equal(kDuck.hitungFinalSen(salon, 2), 350_000_00);

    const kClass = new KalkulatorTagihan(new DiskonPersenTetap('Diskon10', 10), logger);
    assert.equal(kClass.hitungFinalSen(salon, 2), 360_000_00);
    assert.equal(logs.length, 2);
  });
});
```

Saat menjalankan `node .\kode\src\cli-oop2.ts` (atau memeriksa seluruh test lewat `pwsh -NoProfile -File .\kode\uji.ps1`), output konsol persis yang tampil adalah:

```text
=== salon-melati-rekaan & studio-senja-rekaan — OOP 2 TypeScript ===
Polimorfik MLT-SPA: Rp 485.000
Polimorfik SNJ-REKAM: Rp 540.000
Mixin audit=[AUDIT:v1] SNJ-REKAM
Structural duck=Rp 285.000 | Implements class=Rp 486.000 | Log=MLT-SPA|Promo-Akhir-Pekan|28500000 ; SNJ-REKAM|Member-10%|48600000
```

Terlihat bukti langsung seluruh mekanisme polimorfisme berjalan selaras: baik `LayananSalon` maupun `LayananStudioBeraudit` diproses seragam via `readonly LayananDasar[]` (`Rp 485.000` dan `Rp 540.000`), kemampuan tambahan dari `denganJejakAudit` menempel bersih di `studioAudit.formatAudit(...)`, serta `KalkulatorTagihan` sama sekali tidak membedakan antara `promoAkhirPekan` (plain object duck typing) dengan `new DiskonPersenTetap(...)` (class ber-`implements`).

Cermati pula nilai hitung masing-masing baris untuk memastikan mekanisme overriding bekerja tepat: pada `LayananSalon('MLT-SPA', 150_000_00, 35_000_00)`, 3 jam menghasilkan `(3 * 150.000) + 35.000 = Rp 485.000`; sedangkan pada `LayananStudioBeraudit('SNJ-REKAM', 200_000_00)`, durasi 3 jam memicu aturan blok diskon 10% pada parent class `LayananStudio` sehingga `(3 * 200.000) * 0.9 = Rp 540.000`, sementara method `formatAudit(...)` yang ditempelkan oleh mixin tetap bekerja di atas instance yang sama tanpa mengganggu formula tarif induknya sedikit pun. Pada panggilan terakhir, `KalkulatorTagihan` menggabungkan seluruh komponen secara bersih dan merekam log audit terstruktur (`MLT-SPA|Promo-Akhir-Pekan|28500000`) ke logger eksternal tanpa pernah mengikat implementasi kalkulator pada penyimpanan spesifik tertentu. Selain itu, bila kelak Anda merancang method berantai pada base class TypeScript, mengembalikan tipe `this` (polymorphic `this` type) mengizinkan method turunan tetap mempertahankan tipe subclass spesifik `LayananStudioBeraudit` saat dirangkai, bukan menyusut kembali menjadi tipe induk `LayananDasar`.

---

## Konvensi & best practice production

1. **Selalu tambahkan kata kunci `override` di setiap method turunan yang menimpa parent class.** Kebiasaan ini mencegah bug diam-diam bila method induk diubah namanya atau dihapus pada refaktor mendatang.
2. **Utamakan composition dan interface kontrak daripada merangkai `extends` lebih dari satu-dua tingkat atau memakai banyak mixin bertingkat.** Komposisi membuat alur Dependency Injection di NestJS jauh lebih transparan dan ramah test.
3. **Manfaatkan structural typing (duck typing) untuk menyuntikkan mock atau adaptor ringan di unit test maupun skrip kecil** tanpa memaksa pembuatan puluhan class `implements` boilerplate.
4. **Gunakan `abstract class` sebagai token DI di NestJS hanya apabila Anda ingin menghindari dekorator `@Inject(TOKEN)` yang berulang untuk interface murni** — ingat bahwa `interface` TypeScript menghilang seluruhnya saat transpiled/stripped ke JavaScript.
5. **Lindungi batas tipe berstruktur kembar dengan literal tag pembeda atau tipe unik**, agar structural typing tidak mengizinkan dua interface berbeda domain saling masuk tertukar secara tidak sengaja.

---

## Kesalahan umum (anti-pattern)

1. **Mencoba mengecek interface TypeScript di runtime dengan `instanceof` (`if (obj instanceof StrategiDiskon)`).** Karena `interface` dihapus tuntas dari output JavaScript saat build maupun type stripping Node.js, ekspresi `instanceof` pada `interface` selalu gagal kompilasi (`TS2693: 'StrategiDiskon' only refers to a type, but is being used as a value here`). Gunakan properti pembeda (discriminated union) seperti `jenis: 'PERSEN' | 'FLAT'` atau pengecekan `instanceof ClassNyata`.

```typescript
// Pseudo-code (salah — interface hilang di runtime sehingga tidak dapat dipakai bersama instanceof)
function cekStrategi(s: StrategiDiskon) {
  if (s instanceof StrategiDiskon) {
    return true;
  }
}
```

2. **Lupa memanggil `super(...)` sebelum menyentuh `this` di constructor subclass.** Mengakses `this.kode` atau menugaskan properti baru sebelum `super(...)` langsung melempar `ReferenceError` ketika JavaScript dieksekusi di runtime Node.js.
3. **Menumpuk 3–4 lapis mixin (`denganA(denganB(denganC(Base)))`) demi menghindari penulisan komposisi eksplisit.** Rantai mixin bertingkat cepat menghasilkan konflik nama properti tersembunyi antar lapisan, pesan error TypeScript yang panjang sulit dibaca, dan kebingungan saat debugging stack trace. Pakai composition di constructor!
4. **Mengubah signature return atau parameter di method subclass menjadi tidak kompatibel terhadap parent class (melanggar LSP).** Meskipun TypeScript punya beberapa kelonggaran covariance, pastikan subclass selalu menepati kontrak perilaku dan batas error yang dijanjikan oleh `LayananDasar`.

---

## Di dunia nyata

Pada aplikasi manajemen reservasi **salon-melati-rekaan** dan **studio-senja-rekaan** di NestJS, setiap kategori bisnis baru (seperti penambahan kelas layanan spa khusus atau penyewaan alat rekaman harian) tidak pernah ditulis dengan menyalin-tempel seluruh logika checkout atau menambahkan cabang `switch` panjang di controller kasir. Controller hanya memanggil `KalkulatorTagihan` yang mengomposisikan interface `StrategiDiskon` dan `PencatatLog`.

Saat tim marketing mengadakan kampanye promo akhir pekan cepat atau integrasi promo payment gateway eksternal, implementasi strategi cukup ditulis sebagai object literal ringkas atau provider class yang disuntikkan ke container NestJS memakai custom provider token `abstract class` maupun `Symbol`. Bahkan ketika tim QA menulis ratusan test skenario harga promo tanpa database di `node --test`, fungsi test cukup melewatkan object logger 1-baris `{ catat: (m) => logs.push(m) }` memanfaatkan structural typing TypeScript secara maksimal tanpa library mocking eksternal ataupun setup dependency injection berat.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk domain **salon-melati-rekaan** dan **studio-senja-rekaan**, kemudian verifikasi menggunakan `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Abstract class, extends, super, dan override

Buat modul `solusi/latihan-1/hierarki-layanan.ts` beserta unit testnya berisi `abstract class PaketDasar` (dengan method `abstract tarifSen(): number`) dan `class PaketPotong extends PaketDasar` yang meneruskan `nama` lewat `super(nama)` serta menimpa tarif memakai `override tarifSen()`.

- *Kriteria selesai:* Menguji `const p: PaketDasar = new PaketPotong('Potong+Masker', 45_000_00)` lulus `tsc --noEmit` dan `node --test` dengan nilai `145_000_00`.

### Latihan 2 · Structural typing (duck typing) vs class implements

Buat modul `solusi/latihan-2/src/duck-typing-diskon.ts` dengan interface `AturanPromo`, class `PromoPersen implements AturanPromo`, dan fungsi `terapkanPromo(totalSen: number, aturan: AturanPromo)`. Di unit test, kirimkan baik plain object literal `{ potong: () => 25_000_00 }` maupun `new PromoPersen(10)`.

- *Kriteria selesai:* Kedua pemanggilan lulus typecheck ketat tanpa `implements` pada object literal dan mengembalikan `125_000_00` serta `135_000_00`.

### Latihan 3 · Class Mixin aman dan Composition over inheritance

Buat modul `solusi/latihan-3/src/mixin-dan-komposisi.ts` berisi mixin `denganTag` di atas tipe konstruktor `Ctor`, subclass `StudioBertag extends denganTag(LayananStudioMini)`, serta class `OrderKomposisi` yang menerima interface `Kalkulator` via constructor.

- *Kriteria selesai:* Test memverifikasi `StudioBertag` mewarisi field `nama` sekaligus method `tagLabel('SNJ')`, dan `OrderKomposisi` bekerja dengan object duck-typed `{ hitungSen: ... }`.

### Latihan 4 · Strategi CLI diskon dengan error code exit 2

Buat modul CLI `solusi/latihan-4/src/pilih-strategi-cli.ts` berisi fungsi murni `jalankanStrategi(nama: string, totalSen: number)` dan entrypoint CLI yang memetakan `'DISKON10'` / `'PROMO20K'` ke objek `StrategiHitung`, keluar dengan kode `2` apabila strategi tidak dikenal atau nominal tidak valid.

- *Kriteria selesai:* Memanggil `node .\solusi\latihan-4\src\pilih-strategi-cli.ts 'DISKON10' '200000'` mencetak `HASIL strategi=DISKON10 totalAkhirSen=180000`, dan mode `'GRATIS'` keluar dengan kode `2`.

---

## Ringkasan

- Gunakan **`extends`**, **`super(...)`**, dan modifier **`override`** agar hubungan pewarisan class tetap terjaga di compiler tanpa method yatim tak terdeteksi.
- Ingat perbedaan vital TypeScript: **`abstract class`** bertahan di runtime JS (bisa menjadi token DI dan `instanceof`), sedangkan **`interface`** hilang total saat kompilasi/type stripping.
- Manfaatkan **structural typing (duck typing)** sehingga object literal langsung memenuhi kontrak `interface` tanpa kelas boilerplate — terutama sangat nyaman saat menulis stub test.
- Gunakan **mixin** hanya bila benar-benar menambah kemampuan kecil melintang yang bersih, dan utamakan **composition over inheritance** untuk arsitektur layanan backend NestJS.

---

## Referensi resmi

- [Classes: Class Heritage (`extends`, `implements`, `override`) — TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/2/classes.html#class-heritage)
- [Mixins — TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/mixins.html)
- [Type Compatibility & Structural Typing — TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)
- [Custom Providers & Non-Class DI Tokens — NestJS Docs](https://docs.nestjs.com/fundamentals/custom-providers)
- [Composition over Inheritance — MDN / Design Guides](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Inheritance_and_the_prototype_chain)

---

← [07 · OOP 1: class, object & encapsulation](../07-oop-class-object-dan-encapsulation/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [09 · Error handling](../09-error-handling/README.md) →
