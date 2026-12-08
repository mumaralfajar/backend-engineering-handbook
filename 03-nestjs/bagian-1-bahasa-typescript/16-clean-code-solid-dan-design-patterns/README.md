<!-- status:draft -->

# Modul 16 · Clean code, SOLID & design patterns

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menulis kode TypeScript 7 yang ekspresif sesuai prinsip [clean code](../../../05-lampiran/glosarium.md#clean-code): penamaan jelas, function kecil, refactoring dasar, serta penerapan berimbang [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), dan [YAGNI](../../../05-lampiran/glosarium.md#yagni).
2. Menerapkan lima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** pada sistem reservasi **salon-melati-rekaan** dan **studio-senja-rekaan** memakai sistem tipe struktural TypeScript.
3. Memilih serta mengimplementasikan [design pattern](../../../05-lampiran/glosarium.md#design-pattern) Creational ([Factory](../../../05-lampiran/glosarium.md#factory), [Builder](../../../05-lampiran/glosarium.md#builder), serta kehati-hatian pada [Singleton](../../../05-lampiran/glosarium.md#singleton)), Structural ([Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), [Facade](../../../05-lampiran/glosarium.md#facade), [Proxy](../../../05-lampiran/glosarium.md#proxy)), dan Behavioral ([Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer), [Template Method](../../../05-lampiran/glosarium.md#template-method), [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)).
4. Mengenali bagaimana framework **NestJS** menerapkan pola-pola tersebut secara langsung: Decorator (`@Controller`, `@Injectable`), batas enkapsulasi Module (`exports`), Passport Auth Strategy (`JWT` vs `API_KEY`), serta Middleware/Guard Chain of Responsibility.
5. Menutup **Bagian I** dengan fondasi arsitektur kode TypeScript yang teruji, modular, dan siap melangkah ke NestJS 12 di Bagian II.

---

## Konsep

Sepanjang Modul 01 sampai Modul 15, Anda telah menguasai sistem tipe TypeScript 7 (`strict`, `readonly`, discriminated union), asynchronous event loop, struktur `pnpm workspace`, hingga unit testing Vitest. Namun di proyek backend nyata **salon-melati-rekaan** dan **studio-senja-rekaan**, kode yang awalnya bersih bisa cepat membusuk jika tiap fitur baru sekadar ditambal ke dalam satu berkas layanan raksasa berisi ratusan baris `if/else` dan panggilan API pihak ketiga mentah.

**[Clean code](../../../05-lampiran/glosarium.md#clean-code)**, prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)**, dan **[design pattern](../../../05-lampiran/glosarium.md#design-pattern)** membantu tim TypeScript menjaga agar tiap modul memiliki batasan tanggung jawab tegas, mudah diperluas saat muncul skema auth atau diskon baru, serta mudah di-unit-test memakai Vitest. Istimewanya di ekosistem Node.js dan **NestJS**, struktur banyak pola klasik menjadi jauh lebih ringan berkat fungsi kelas satu (first-class functions — tanpa perlu selalu membungkus sebaris logika menjadi empat class boilerplate!).

```
Peta Clean Code, SOLID & Design Patterns (TypeScript 7 + NestJS Style)
   │
   ├──► Clean Code & Refactoring: Penamaan Jelas | Function Kecil | DRY · KISS · YAGNI
   │
   ├──► 5 Pilar SOLID di TypeScript: SRP · OCP · LSP · ISP · DIP (Interface struktural & fungsi)
   │
   └──► 3 Keluarga Design Patterns & Wujud Nyatanya di NestJS 12:
           ├─► Creational : Builder, Factory, Singleton -> Provider Scope & useFactory
           ├─► Structural : Adapter, Decorator, Facade  -> @Injectable, @Controller, Wrapper Adapter
           └─► Behavioral : Strategy, Observer, Template, Chain -> Passport Auth, EventEmitter2, Guard/Middleware
```

### 1. Clean Code, Function Kecil, Refactoring Dasar, dan DRY / KISS / YAGNI

Dalam pengembangan harian backend TypeScript, kode yang bersih ditandai oleh empat praktik inti:
- **Penamaan deskriptif & unit eksplisit**: hindari nama kabur seperti `data`, `val`, atau `harga` tanpa satuan mata uang! Gunakan `subtotalSen`, `daftarSlotStudio`, `buatStrategiAuth`, dan jaga konsistensi `camelCase` untuk fungsi/variabel serta `PascalCase` untuk interface/class.
- **Function ringkas dengan early return & guard clause**: tangani input invalid (`if (subtotalSen <= 0) throw new RangeError(...)`) di baris teratas fungsi sehingga jalur sukses utama tetap rata tanpa indentasi `if` beranak lima tingkat. Ketika fungsi mulai menangani dua fase terpisah (validasi input + format pesan keluar), lakukan [refactoring](../../../05-lampiran/glosarium.md#refactoring) Extract Function supaya tiap fungsi mudah dibaca dan diuji independen. Sebelum mulai me-refaktor kode produksi, pastikan suite pengujian unit Vitest dari Modul 15 berada dalam kondisi hijau sebagai pengaman agar pemindahan fungsi atau konversi percabangan `if/else` ke Strategy tidak mengubah perhitungan nominal minor unit `sen` secara tidak sengaja.

Pahami pula keseimbangan tiga prinsip desain klasik:
1. **[DRY](../../../05-lampiran/glosarium.md#dry) (Don't Repeat Yourself)**: pusatkan aturan bisnis inti (misalnya rumus pembulatan potongan 15% atau aturan batas booking minor unit `sen`) pada satu fungsi otoritatif agar perubahan aturan cukup dilakukan di satu lokasi. Namun berhati-hatilah menyatukan dua potongan kode yang kebetulan mirip secara sintaksis jika alasan perubahannya berbeda di masa depan (Wrong DRY).
2. **[KISS](../../../05-lampiran/glosarium.md#kiss) (Keep It Simple, Stupid)**: jika objek readonly bertipe interface dan dua fungsi murni sudah menyelesaikan kebutuhan saat ini dengan sempurna, jangan memaksakan class abstrak lima level hanya agar terlihat canggih.
3. **[YAGNI](../../../05-lampiran/glosarium.md#yagni) (You Aren't Gonna Need It)**: bangun abstraksi ketika kebutuhan variasinya nyata, bukan berdasarkan spekulasi fitur lima tahun mendatang yang belum tentu pernah diminta bisnis.

Tiga langkah refactoring paling bernilai dalam proyek backend TypeScript sehari-hari adalah: memisahkan efek samping I/O (kirim SMS, panggilan DB) ke boundary interface sesuai DIP, menyederhanakan banyak parameter menjadi satu interface objek bertipe `readonly`, serta mengganti rantai panjang `if (jenis === ...)` yang terus bertambah setiap bulan dengan objek `StrategiAuth` atau peta `Record<Kode, Handler>`.

### 2. Lima Prinsip SOLID dengan Kekuatan Tipe Struktural TypeScript

Berbeda dari C# atau Java yang mewajibkan deklarasi `implements`, sistem **[structural typing](../../../05-lampiran/glosarium.md#structural-typing)** di TypeScript menganggap objek literal biasa maupun fungsi sudah memenuhi kontrak interface selama bentuk properti dan signature-nya cocok—membuat penerapan **[SOLID](../../../05-lampiran/glosarium.md#solid)** di TypeScript terasa sangat luwes dan bebas boilerplate!

| Prinsip | Esensi Aturan | Gejala Pelanggaran di Kode TS/Node | Solusi Bersih di Modul Ini (`pola-desain.ts`) |
| :--- | :--- | :--- | :--- |
| **Single Responsibility (SRP)** | Satu modul/class memegang satu alasan perubahan bisnis | Satu file `BookingService.ts` mengurus diskon, SMS gateway, & pipeline auth HTTP | Pemisahan `BuilderBooking`, `StrategiDiskonLayanan`, `AdaptorSmsGateway`, & `FasadReservasi` |
| **Open/Closed (OCP)** | Ekstensi perilaku baru tanpa menyunting inti kode stabil | Rantai `if (skema === 'jwt') ... else if ('api-key') ...` tersebar di banyak guard | Mendefinisikan interface `StrategiAuth` lalu menambah `StrategiApiKey` baru secara terpisah |
| **Liskov Substitution (LSP)** | Semua implementasi interface mematuhi kontrak penuh tanpa kejutan | Implementasi tertentu melempar `Error('Not implemented')` pada method interface wajib | Memastikan `StrategiJwt` maupun `StrategiApiKey` sama-sama mengembalikan boolean valid dengan aman |
| **Interface Segregation (ISP)** | Kontrak interface kecil fokus tepat pada yang dibutuhkan pemanggil | Interface raksasa `BackendGateway` berisi method SMS, pembayaran, laporan, & upload gambar | Interface minimalis satu tujuan: `GatewayNotifikasi`, `StrategiAuth`, `StrategiDiskonLayanan` |
| **Dependency Inversion (DIP)** | Layanan inti bergantung pada kontrak abstrak (interface), bukan SDK luar | `FasadReservasi` langsung memanggil `new GatewaySmsLama()` di dalam methodnya | `FasadReservasi` menerima abstraksi `GatewayNotifikasi` via constructor (pondasi NestJS `@Inject`) |

### 3. Pola Creational: Builder, Factory, dan Risiko Module-Level Singleton

- **[Factory](../../../05-lampiran/glosarium.md#factory)** (`buatStrategiAuth('jwt' | 'api-key')`): memusatkan penciptaan varian implementasi di satu fungsi pabrik dengan validasi tipe union literal TypeScript, sehingga pemanggil cukup berinteraksi dengan `StrategiAuth` tanpa peduli class mana yang di-instansiasi.
- **[Builder](../../../05-lampiran/glosarium.md#builder)** (`BuilderBooking`): merakit objek konfigurasi atau booking bertahap via chaining fluent (`.denganKode(...).untukMerek(...).denganSubtotalSen(...).build()`) sambil memvalidasi seluruh invariant di `.build()` sebelum mengeluarkan objek bertipe `readonly`. Selain validasi invariant, pola Builder juga bersinergi dengan `erasableSyntaxOnly` bila memakai private `#field` ECMAScript!
- **[Singleton](../../../05-lampiran/glosarium.md#singleton) di Node.js & Kenapa Wajib Waspada**: ingat bahwa **ESM module caching** di Node.js secara alami membuat variabel ekspor tingkat atas berperilaku layaknya singleton di dalam satu proses V8. Menyimpan state permintaan mutable di variabel modul global (`let tenantAktif = ...`) akan langsung memicu kebocoran data lintas request di event loop single-threaded dan mengacaukan eksekusi paralel test Vitest! Di **NestJS**, hampir semua `@Injectable()` memang bersifat singleton per DI container secara default, namun wajib **stateless** terhadap data request individu (konteks per-request memakai `AsyncLocalStorage` dari Modul 13 atau scope `REQUEST` hanya bila terpaksa).

### 4. Pola Structural & Decorator: Adapter, Functional Decorator, Facade, Proxy

Pola Structural sangat bersinar di TypeScript karena fungsi adalah objek kelas satu:
- **[Adapter](../../../05-lampiran/glosarium.md#adapter)** (`AdaptorSmsGateway`): mengisolasi layanan bisnis kita dari perubahan signature SDK SMS/WhatsApp eksternal (`GatewaySmsLama.dispatchText(phone, text)`), menerjemahkannya ke kontrak bersih aplikasi (`GatewayNotifikasi.kirim(idPelanggan, isi)`).
- **[Decorator](../../../05-lampiran/glosarium.md#decorator)** (`denganAuditLog(gateway, jejak)`): lihat betapa ringkasnya menulis Decorator di TypeScript menggunakan wrapper fungsi tingkat tinggi—tanpa sub-classing, cukup terima `GatewayNotifikasi`, kembalikan objek baru ber-interface identik yang mencatat `LOG:...` setelah panggilan inti selesai! (Dan ingat: di NestJS sendiri, sintaks `@Controller()`, `@Injectable()`, `@Get()` memanfaatkan fitur ECMAScript/TypeScript Decorators sebagai metadata wrapper deklaratif di atas class dan method!)
- **[Facade](../../../05-lampiran/glosarium.md#facade)** (`FasadReservasi`): membungkus perhitungan diskon (`StrategiDiskonLayanan`), pemanggilan `GatewayNotifikasi`, dan penerbitan event ke `BusEventReservasi` dalam satu method bisnis tingkat tinggi `selesaikan(...)`.
- **[Proxy](../../../05-lampiran/glosarium.md#proxy)**: selain wrapper interface atau `new Proxy(target, handler)` bawaan JavaScript untuk mencegat akses properti/method secara dinamis (seperti yang dipakai oleh reaktivitas framework frontend atau mock test), konsep pembatas akses transparan juga mendasari NestJS Interceptors & Guards yang mengintersep panggilan sebelum controller dieksekusi.

### 5. Pola Behavioral & Arsitektur NestJS (`Module`, `Passport Strategy`, `Middleware / Guard Chain`)

Keempat pola Behavioral modul ini langsung memetakan blok bangunan utama **NestJS 12** di Bagian II nanti:
1. **[Strategy](../../../05-lampiran/glosarium.md#strategy) -> `@nestjs/passport` Authentication Strategies**: di aplikasi produksi **salon-melati-rekaan & studio-senja-rekaan**, tim biasa mendukung otentikasi ganda: token JWT untuk pelanggan aplikasi web/mobile dan API Key untuk integrasi mitra kasir POS. Pola Passport Strategy (`PassportStrategy(Strategy)` di NestJS) memisahkan mekanisme validasi tiap skema kredensial persis seperti `StrategiJwt` dan `StrategiApiKey` pada latihan kita!
2. **[Observer](../../../05-lampiran/glosarium.md#observer) -> `@nestjs/event-emitter` (`EventEmitter2`)**: alih-alih membuat controller checkout memanggil lima layanan notifikasi dan analitik satu per satu secara sinkron, `BusEventReservasi` menerbitkan event domain ke daftar pendengar independen—di NestJS terwujud menjadi `eventEmitter.emit('booking.selesai', ...)` dan dekorator `@OnEvent('booking.selesai')`.
3. **[Template Method](../../../05-lampiran/glosarium.md#template-method)**: menstandarkan urutan eksekusi tetap (`header() -> prosesInti() -> footer()`) di class induk abstrak sambil menyerahkan langkah variasi ke turunan (`CheckoutStudioTemplate`).
4. **[Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility) -> NestJS Middleware, Guards, Interceptors & Pipes**: sebagaimana fungsi `jalankanPipeline(steps, ctx, handlerAkhir)` kita di latihan ini, setiap permintaan HTTP di NestJS melintasi rantai tahap terurut (Middleware -> Guard otentikasi -> Interceptor sebelum handler -> Pipe validasi -> Controller -> Interceptor sesudah handler). Tiap mata rantai berhak menghentikan aliran (short-circuit, misalnya membalas `401 Unauthorized` saat `validasiKredensial` mengembalikan `false`) atau meneruskan eksekusi ke tautan berikutnya dengan `next()`. Memahami urutan eksekusi rantai request lifecycle ini sangat menentukan posisi tepat meletakkan validasi token vs transformasi DTO nanti di Bagian II.

> [!IMPORTANT]
> **Di production:** Manfaatkan **Module Encapsulation (`exports`)** di NestJS bersama prinsip **DIP & Facade**: ketika sebuah fitur (misalnya `NotifikasiModule`) punya lima helper internal, jangan pernah meng-export semuanya! Cukup ekspos satu kontrak layanan/fasad publik di array `exports: [...]` agar modul lain hanya berinteraksi lewat pintu resmi, menjaga kode mudah di-refactor kapan saja tanpa memutus puluhan file pemanggil lain.

> [!WARNING]
> **Jebakan:** Di TypeScript yang mengaktifkan `"erasableSyntaxOnly": true` (untuk native execution Node.js 26 seperti di Bagian I), sintaks **`@Decorator`** dan constructor parameter properties (`constructor(private svc: Svc)`) sengaja ditolak oleh compiler karena menghasilkan kode runtime tambahan! Untuk pola Decorator runtime di modul TypeScript murni tanpa compiler NestJS/TSC penuh, pilih **Functional Decorator** (`denganAuditLog(gateway, jejak)`); sedangkan `@Controller()` dan `@Injectable()` milik NestJS di Bagian II nanti dikompilasi resmi melalui compiler TypeScript/SWC NestJS CLI!

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada **TypeScript 7 (`tsgo`) + Node.js 26**, sistem tipe struktural bersama fitur `#private` ECMAScript native membuat implementasi Builder, Strategy, Adapter, Functional Decorator, dan Pipeline Chain berjalan jauh lebih cepat sekaligus bebas boilerplate `public/private` sintaksis lama—dan menjadi pondasi mulus sebelum Anda menggunakan NestJS 12 dengan DI container lengkap di Bagian II.

---

## Praktik

Pada latihan utama ini kita membangun demonstrasi menyeluruh prinsip Clean Code, SOLID, dan seluruh keluarga Design Patterns untuk domain **salon-melati-rekaan & studio-senja-rekaan** di folder `03-nestjs/bagian-1-bahasa-typescript/16-clean-code-solid-dan-design-patterns/kode/` dengan kode utama `src/pola-desain.ts`, skrip `src/cli-pola.ts`, dan suite unit test `test/pola-desain.test.ts` (sepenuhnya patuh `"erasableSyntaxOnly": true` maupun build `tsconfig.build.json`).

### Implementasi Pola Lengkap TypeScript: `src/pola-desain.ts` & `src/cli-pola.ts`

```ts
// File: src/pola-desain.ts
// 1. SOLID (OCP, DIP) + Passport-Style Strategy + Factory
export interface StrategiAuth {
  readonly skema: string;
  validasiKredensial(token: string): boolean;
}

export class StrategiJwt implements StrategiAuth {
  readonly skema = 'JWT';
  validasiKredensial(token: string): boolean {
    return token.startsWith('JWT-') && token.length > 8;
  }
}

export class StrategiApiKey implements StrategiAuth {
  readonly skema = 'API_KEY';
  validasiKredensial(token: string): boolean {
    return token.startsWith('KEY-') && token.length >= 10;
  }
}

export function buatStrategiAuth(jenis: 'jwt' | 'api-key'): StrategiAuth {
  switch (jenis) {
    case 'jwt':
      return new StrategiJwt();
    case 'api-key':
      return new StrategiApiKey();
  }
}

export interface StrategiDiskonLayanan {
  hitungDiskonSen(subtotalSen: number): number;
}

export const diskonStandar: StrategiDiskonLayanan = {
  hitungDiskonSen: () => 0,
};

export const diskonPaketDuo: StrategiDiskonLayanan = {
  hitungDiskonSen: (subtotalSen) => Math.round((subtotalSen * 15) / 100),
};

// 2. Builder (objek immutable tervalidasi untuk salon & studio)
export interface BookingLayanan {
  readonly kode: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly subtotalSen: number;
  readonly catatan: string;
}

export class BuilderBooking {
  #kode = '';
  #merek: 'salon-melati-rekaan' | 'studio-senja-rekaan' = 'salon-melati-rekaan';
  #subtotalSen = 0;
  #catatan = 'Standar';

  denganKode(kode: string): this {
    this.#kode = kode;
    return this;
  }

  untukMerek(merek: 'salon-melati-rekaan' | 'studio-senja-rekaan'): this {
    this.#merek = merek;
    return this;
  }

  denganSubtotalSen(sen: number): this {
    this.#subtotalSen = sen;
    return this;
  }

  denganCatatan(catatan: string): this {
    this.#catatan = catatan;
    return this;
  }

  build(): BookingLayanan {
    if (!this.#kode.trim()) {
      throw new Error('Kode booking wajib diisi.');
    }
    if (!Number.isInteger(this.#subtotalSen) || this.#subtotalSen <= 0) {
      throw new RangeError('Subtotal sen harus integer positif.');
    }
    return {
      kode: this.#kode,
      merek: this.#merek,
      subtotalSen: this.#subtotalSen,
      catatan: this.#catatan,
    };
  }
}

// 3. Adapter + Functional Decorator + Observer + Facade
export interface GatewayNotifikasi {
  kirim(idPelanggan: string, isi: string): string;
}

export class GatewaySmsLama {
  dispatchText(phone: string, text: string): string {
    return `SMS[${phone}]:${text}`;
  }
}

export class AdaptorSmsGateway implements GatewayNotifikasi {
  readonly #smsLama: GatewaySmsLama;

  constructor(smsLama: GatewaySmsLama) {
    this.#smsLama = smsLama;
  }

  kirim(idPelanggan: string, isi: string): string {
    return this.#smsLama.dispatchText(idPelanggan, isi);
  }
}

export function denganAuditLog(
  gateway: GatewayNotifikasi,
  jejak: string[],
): GatewayNotifikasi {
  return {
    kirim(idPelanggan, isi) {
      const hasil = gateway.kirim(idPelanggan, isi);
      jejak.push(`LOG:${hasil}`);
      return hasil;
    },
  };
}

export type PendengarReservasi = (kode: string, totalSen: number) => void;

export class BusEventReservasi {
  readonly #pendengar: PendengarReservasi[] = [];

  berlangganan(fn: PendengarReservasi): void {
    this.#pendengar.push(fn);
  }

  terbitkan(kode: string, totalSen: number): void {
    for (const fn of this.#pendengar) {
      fn(kode, totalSen);
    }
  }
}

export class FasadReservasi {
  readonly #notif: GatewayNotifikasi;
  readonly #bus: BusEventReservasi;

  constructor(notif: GatewayNotifikasi, bus: BusEventReservasi) {
    this.#notif = notif;
    this.#bus = bus;
  }

  selesaikan(
    booking: BookingLayanan,
    diskon: StrategiDiskonLayanan,
  ): { totalSen: number; buktiKirim: string } {
    const potonganSen = diskon.hitungDiskonSen(booking.subtotalSen);
    const totalSen = booking.subtotalSen - potonganSen;
    const buktiKirim = this.#notif.kirim(booking.kode, `TOTAL=${totalSen}`);
    this.#bus.terbitkan(booking.kode, totalSen);
    return { totalSen, buktiKirim };
  }
}

// 4. Template Method
export abstract class AlurCheckoutTemplate {
  jalankan(kode: string): string {
    return `${this.header()} -> ${this.prosesInti(kode)} -> ${this.footer()}`;
  }

  protected header(): string {
    return 'MULAI';
  }

  protected abstract prosesInti(kode: string): string;

  protected footer(): string {
    return 'SELESAI';
  }
}

export class CheckoutStudioTemplate extends AlurCheckoutTemplate {
  protected override prosesInti(kode: string): string {
    return `KUNCI_SLOT(${kode})`;
  }
}

// 5. Chain of Responsibility (Middleware / NestJS Guard Pipeline)
export interface KonteksRequest {
  readonly token: string;
  readonly merek: string;
}

export type MiddlewareStep = (ctx: KonteksRequest, next: () => string) => string;

export function jalankanPipeline(
  steps: readonly MiddlewareStep[],
  ctx: KonteksRequest,
  handlerAkhir: (ctx: KonteksRequest) => string,
): string {
  let rantai: () => string = () => handlerAkhir(ctx);
  for (let i = steps.length - 1; i >= 0; i--) {
    const stepSaatIni = steps[i];
    const lanjut = rantai;
    rantai = () => stepSaatIni(ctx, lanjut);
  }
  return rantai();
}
```

```ts
// File: src/cli-pola.ts
import {
  AdaptorSmsGateway,
  BuilderBooking,
  BusEventReservasi,
  CheckoutStudioTemplate,
  FasadReservasi,
  GatewaySmsLama,
  buatStrategiAuth,
  denganAuditLog,
  diskonPaketDuo,
  jalankanPipeline,
} from './pola-desain.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Clean Code, SOLID & Design Patterns ===');

const booking = new BuilderBooking()
  .denganKode('SSR-88')
  .untukMerek('studio-senja-rekaan')
  .denganSubtotalSen(400_000_00)
  .denganCatatan('Paket Potret')
  .build();

const logAudit: string[] = [];
const notifDekorasi = denganAuditLog(new AdaptorSmsGateway(new GatewaySmsLama()), logAudit);

const eventRekaman: string[] = [];
const bus = new BusEventReservasi();
bus.berlangganan((kode, totalSen) => {
  eventRekaman.push(`OBSERVER:${kode}:${totalSen}`);
});

const fasad = new FasadReservasi(notifDekorasi, bus);
const hasil = fasad.selesaikan(booking, diskonPaketDuo);

const auth = buatStrategiAuth('jwt');
const statusPipeline = jalankanPipeline(
  [
    (ctx, next) => (auth.validasiKredensial(ctx.token) ? next() : '401_UNAUTHORIZED'),
    (ctx, next) => `TENANT[${ctx.merek}]->${next()}`,
  ],
  { token: 'JWT-MELATI-01', merek: booking.merek },
  () => '200_OK',
);

const tpl = new CheckoutStudioTemplate();
console.log(`Facade+Builder+Strategy | totalSen=${hasil.totalSen} | bukti=${hasil.buktiKirim}`);
console.log(`Decorator=${logAudit[0]} | Observer=${eventRekaman[0]}`);
console.log(`TemplateMethod=${tpl.jalankan(booking.kode)} | AuthChain=${statusPipeline}`);
```

### Pengujian Unit Terstruktur: `test/pola-desain.test.ts`

```ts
// File: test/pola-desain.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AdaptorSmsGateway,
  BuilderBooking,
  BusEventReservasi,
  CheckoutStudioTemplate,
  FasadReservasi,
  GatewaySmsLama,
  buatStrategiAuth,
  denganAuditLog,
  diskonPaketDuo,
  diskonStandar,
  jalankanPipeline,
} from '../src/pola-desain.ts';

describe('Modul 16 · Clean Code, SOLID & Design Patterns', () => {
  it('membangun booking valid via Builder dan menolak subtotal nol', () => {
    const b = new BuilderBooking()
      .denganKode('SMR-01')
      .untukMerek('salon-melati-rekaan')
      .denganSubtotalSen(100_000_00)
      .build();
    assert.equal(b.kode, 'SMR-01');
    assert.throws(() => new BuilderBooking().denganKode('X').denganSubtotalSen(0).build(), RangeError);
  });

  it('menghubungkan Facade, Adapter, Decorator, Strategy, dan Observer', () => {
    const logs: string[] = [];
    const events: string[] = [];
    const bus = new BusEventReservasi();
    bus.berlangganan((kode, total) => events.push(`${kode}:${total}`));

    const fasad = new FasadReservasi(
      denganAuditLog(new AdaptorSmsGateway(new GatewaySmsLama()), logs),
      bus,
    );
    const b = new BuilderBooking().denganKode('SSR-10').denganSubtotalSen(200_000_00).build();
    const res = fasad.selesaikan(b, diskonPaketDuo);

    assert.equal(res.totalSen, 170_000_00);
    assert.equal(diskonStandar.hitungDiskonSen(200_000_00), 0);
    assert.equal(logs[0], 'LOG:SMS[SSR-10]:TOTAL=17000000');
    assert.equal(events[0], 'SSR-10:17000000');
  });

  it('menjalankan Template Method, Strategy Auth, dan Chain of Responsibility', () => {
    assert.equal(
      new CheckoutStudioTemplate().jalankan('SSR-5'),
      'MULAI -> KUNCI_SLOT(SSR-5) -> SELESAI',
    );
    const jwt = buatStrategiAuth('jwt');
    const apiKey = buatStrategiAuth('api-key');
    assert.equal(apiKey.validasiKredensial('KEY-VALID-1'), true);
    const hasil = jalankanPipeline(
      [(ctx, next) => (jwt.validasiKredensial(ctx.token) ? next() : '401')],
      { token: 'BURUK', merek: 'salon-melati-rekaan' },
      () => '200',
    );
    assert.equal(hasil, '401');
  });
});
```

Jalankan pemeriksaan typecheck (`tsc --noEmit`), kompilasi `tsconfig.build.json` (`dist/cli-pola.js`), native execution `.ts`, unit test, serta empat latihan melalui `pwsh -NoProfile -File .\kode\uji.ps1`. Output `node ./src/cli-pola.ts` mencetak persis:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Clean Code, SOLID & Design Patterns ===
Facade+Builder+Strategy | totalSen=34000000 | bukti=SMS[SSR-88]:TOTAL=34000000
Decorator=LOG:SMS[SSR-88]:TOTAL=34000000 | Observer=OBSERVER:SSR-88:34000000
TemplateMethod=MULAI -> KUNCI_SLOT(SSR-88) -> SELESAI | AuthChain=TENANT[studio-senja-rekaan]->200_OK
```

Perhatikan bagaimana kesederhanaan struktural TypeScript membiarkan kita menggunakan objek literal polos untuk `diskonStandar` / `diskonPaketDuo` maupun function wrapper `denganAuditLog(...)` sebagai Decorator tanpa perlu menyusun hierarki class tebal, sekaligus tetap memvalidasi seluruh kontrak secara ketat oleh `tsc` dan `node --test`.

Mari cermati tiga pelajaran arsitektur paling praktis dari implementasi `pola-desain.ts` dan `cli-pola.ts` untuk platform **salon-melati-rekaan & studio-senja-rekaan**:
1. **Pemisahan Validasi Invariant dari Logika Pengiriman**: seluruh pengecekan awal (`kode` wajib terisi, `subtotalSen` harus integer positif) ditangani oleh `BuilderBooking.build()` sebelum objek `BookingLayanan` tercipta. Berkat kontrak itu, `FasadReservasi.selesaikan(...)` selalu menerima objek yang dijamin valid tanpa perlu mengulang cek defensive di lima lapisan berbeda!
2. **Komposisi Decorator dan Observer tanpa Ketergantungan Sirkular**: baik `denganAuditLog` maupun `BusEventReservasi` menyisipkan log serta notifikasi dari luar tanpa mengubah baris implementasi `AdaptorSmsGateway`. Anda pun dapat mengganti seluruh implementasi SMS lama dengan fake di test atau dengan provider WhatsApp Cloud API baru nanti hanya dengan mengganti satu class adaptor.
3. **Kesiapan Memasuki Ekosistem NestJS 12 di Bagian II**: saat proyek berpindah dari Node.js TypeScript polos menuju framework NestJS pada Modul 17, seluruh pola `buatStrategiAuth`, `BusEventReservasi`, `FasadReservasi`, dan `jalankanPipeline` tetap hidup persis dengan pola konseptual yang sama—hanya dibungkus rapi oleh IoC Container `@Module()` serta dekorator `@Injectable()` dan `@UseGuards()`.

---

## Konvensi & best practice production

1. **Pilih komposisi fungsi & interface tipis (ISP & DIP) ketimbang pewarisan berjenjang**: cukup terima kontrak `GatewayNotifikasi` atau callback fungsi di argumen atau constructor supaya mudah diganti fake atau mock di Vitest tanpa perlu menyusun hierarki class abstrak berlapis yang kaku.
2. **Bungkus SDK pihak ketiga dengan Adapter tipis**: jangan pernah mengimpor kelas SDK eksternal seperti Stripe, Midtrans, atau client SMS vendor langsung di puluhan service domain **salon-melati-rekaan**. Ketika penyedia layanan pembayaran berubah atau memperbarui versi API mereka, cukup perbarui satu file adaptor tanpa menggoyahkan logika harga maupun reservasi.
3. **Gunakan `readonly` secara agresif pada interface DTO & state Builder** guna mencegah mutasi diam-diam yang sulit dilacak saat objek dilewatkan melewati pipeline middleware atau observer event asinkron di Node.js.
4. **Manfaatkan DI Container NestJS (`@Module`, `exports`, `@Injectable`) untuk komposisi Singleton stateless**, dan hindari variabel state per-request di scope tingkat modul file! Setiap request yang datang secara bersamaan wajib membawa konteks tenant dan ID transaksi melalui argumen fungsi atau konteks request resmi.
5. **Terapkan refactoring kecil kontinu (Boy Scout Rule)**: setiap kali memperbaiki bug di suatu fungsi, rapikan penamaan yang membingungkan dan ekstrak blok berulang yang sudah jelas punya unit test hijau agar utang teknis tidak menumpuk dari sprint ke sprint.
6. **Jauhi over-engineering spekulatif (KISS & YAGNI)**: jangan membuat factory + builder + abstract template bila satu fungsi TypeScript 15 baris yang jelas dan teruji sudah tuntas memecahkan masalah bisnis yang ada hari ini.

Selain enam poin tersebut, biasakan meninjau ukuran berkas sumber serta batas antar-fitur secara berkala pada setiap code review tim: ketika satu fungsi mulai membutuhkan lebih dari tiga argumen opsional atau menggabungkan validasi skema bersama panggilan jaringan luar, itulah sinyal dini untuk memperkenalkan object parameter atau memecah kolaborator baru secara terukur.

---

## Kesalahan umum (anti-pattern)

### 1. Membiarkan "Service Dewa" (God Class) menguasai seluruh modul NestJS

Meletakkan validasi voucher, kalkulasi pajak, pengiriman WhatsApp, query Prisma langsung, dan pembuatan faktur PDF ke dalam satu file `BookingService` 1.500 baris meniadakan prinsip SRP, menyebabkan ketergantungan sirkular antar-modul, serta membuat unit testing hampir mustahil dijalankan tanpa me-mock dua puluh dependensi.

### 2. Menaruh state per-request pada singleton atau variabel global modul (`let currentTenant`)

```ts
// Anti-pattern: di event loop Node.js single-threaded, request B menimpa tenant milik request A!
export let currentTenant = '';
```

Baik pada variabel global modul maupun field mutable di dalam `@Injectable()` singleton default NestJS, penyimpanan data request pada state bersama langsung memicu kebocoran data tenant antar-pelanggan begitu terjadi `await` I/O paralel.

### 3. Mengakali Strategy dengan ratusan `if/else` bertumpuk di setiap tempat pemanggil

Menyalin `if (paket === 'DUO') ... else if (paket === 'VIP') ...` di handler booking, endpoint invoice PDF, dan worker pengingat melanggar OCP dan DRY; satu penambahan paket promo baru memaksa penyuntingan lima tempat berbeda dengan risiko tinggi terlewat.

### 4. Menerapkan Pattern Berlebihan Tanpa Masalah Nyata (Over-Engineering)

Membungkus fungsi sederhana pembagi minor unit sen menjadi lima file abstrak `IStrategy`, `AbstractBaseStrategy`, `StrategyFactory`, `StrategyFactoryBuilder`, dan `StrategyFacade` tanpa variasi kebutuhan di depan mata hanyalah pemborosan kompleksitas yang menyulitkan onboarding anggota baru.

### 5. Mengabaikan Enkapsulasi Modul (Mengimpor Deep Path Internal Paket Lain)

Mengimpor langsung `import { internalHelper } from '../../pembayaran/internal/rumus.ts'` merusak batas modularitas dan menyulitkan tim melakukan refactoring internal modul tersebut. Gunakan kontrak ekspor publik yang eksplisit (`@Module({ exports: [...] })` di NestJS atau `"exports"` di `package.json`).

---

## Di dunia nyata

Dalam arsitektur **NestJS 12** produksi untuk **salon-melati-rekaan & studio-senja-rekaan**, seluruh konsep Clean Code, SOLID, dan Design Patterns modul ini langsung menjelma menjadi struktur kode inti framework:

1. **NestJS Module Encapsulation + Facade Pattern**: modul `ReservasiModule` mengekspos `FasadReservasi` melalui `@Module({ exports: [FasadReservasi] })` sembari menyembunyikan detail adaptor gateway SMS lama, penjadwalan pekerja latar, dan komponen pembantu lain secara privat di dalam modulnya. Modul lain yang membutuhkan fitur pemesanan cukup bergantung pada fasad publik tersebut tanpa mengetahui bagaimana tabel reservasi di-query di balik layar.
2. **Passport Strategy Pattern untuk Multi-Tenant Auth**: endpoint publik dashboard mendukung `StrategiJwt` untuk login browser admin salon, sedangkan webhook atau mesin POS cabang memakai `StrategiApiKey`. Keduanya berbagi satu Guard berbasiskan Strategy Pattern sehingga controller tidak pernah tahu menahu format kredensial apa yang dikirim oleh klien!
3. **Middleware, Guard & Interceptor Pipeline (Chain of Responsibility + Decorator)**: permintaan klien melintasi rantai middleware logging -> JWT AuthGuard -> TenantGuard -> ValidationPipe -> Controller -> TransformInterceptor respons JSON secara rapi tanpa mengotori controller dengan logika boilerplate keamanan, validasi peran, maupun logging metrik latensi yang berulang.

```
Alur Request NestJS 12 (Preview Bagian II — salon-melati-rekaan & studio-senja-rekaan)
  HTTP Request -> [Middleware & Guards (Chain of Responsibility): JWT / API Key Strategy]
                    └─► [ValidationPipe & Controller]
                          └─► FasadReservasi (SOLID DIP + Functional Decorator Log + Adapter)
                                └─► EventEmitter2 (Observer) -> WhatsApp & Poin Member
```

Selamat! Dengan tuntasnya Modul 16 ini, Anda resmi menyelesaikan **seluruh Bagian I (Bahasa dari nol: TypeScript 7)** dari dasar sintaks, tipe struktural, OOP, collection, functional programming, async event loop, pnpm workspace, unit testing Vitest, hingga Clean Code, SOLID, dan Design Patterns—siap melaju ke **Bagian II: Fondasi Framework NestJS 12**!

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini lalu uji seluruhnya melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Refactoring Percabangan Menjadi OCP Strategy (`strategi-diskon.ts`)**: Buat fungsi `terapkanStrategiHarga(subtotalSen, strategi)` dengan interface `StrategiHarga` (`strategiMember` diskon 15% vs `strategiTamu` tanpa diskon) di `solusi/latihan-1/`.
   *Kriteria selesai:* `terapkanStrategiHarga(200_000_00, strategiMember)` mengembalikan `170_000_00` dan lulus `tsc --noEmit` + `node --test`. Pembanding: [strategi-diskon.ts](./solusi/latihan-1/strategi-diskon.ts) dan [strategi-diskon.test.ts](./solusi/latihan-1/strategi-diskon.test.ts).

2. **Latihan 2 · Builder & Functional Decorator (`builder-decorator.ts`)**: Bangun `BuilderPaket` dengan `#id` + `#hargaSen` yang memvalidasi nilai positif di `.build()`, lalu bungkus fungsi eksekutornya memakai functional decorator `denganCapWaktu` di `solusi/latihan-2/`.
   *Kriteria selesai:* Hasil dekorasi atas `PaketReservasi('SMR-3', 150_000_00)` mengembalikan `'AUDIT->SMR-3:15000000'`. Pembanding: [builder-decorator.ts](./solusi/latihan-2/src/builder-decorator.ts) dan [builder-decorator.test.ts](./solusi/latihan-2/test/builder-decorator.test.ts).

3. **Latihan 3 · Passport-Style Auth Strategy & Observer (`auth-observer.ts`)**: Implementasikan `BearerAuth` (`verifikasi(token)`) bersama `EventDispatcher` (Observer) yang menyiarkan event ke seluruh listener di `solusi/latihan-3/`.
   *Kriteria selesai:* `BearerAuth` mengembalikan `true` untuk `'BEARER-OK'` dan `EventDispatcher` mencatat `'LOGIN_SUKSES'` di unit test. Pembanding: [auth-observer.ts](./solusi/latihan-3/src/auth-observer.ts) dan [auth-observer.test.ts](./solusi/latihan-3/test/auth-observer.test.ts).

4. **Latihan 4 · Aplikasi CLI Guard Chain of Responsibility (`pipeline-booking-cli.ts`)**: Buat program CLI di `solusi/latihan-4/` yang mengeksekusi rantai guard memvalidasi awalan token `JWT-` serta tenant valid (`salon-melati-rekaan` atau `studio-senja-rekaan`).
   *Kriteria selesai:* Argumen `JWT-99 salon-melati-rekaan` mencetak `LOLOS_PIPELINE | tenant=salon-melati-rekaan` (`exit 0`), sedangkan token tidak sah keluar dengan kode `2`. Pembanding: [pipeline-booking-cli.ts](./solusi/latihan-4/src/pipeline-booking-cli.ts) dan [pipeline-booking-cli.test.ts](./solusi/latihan-4/test/pipeline-booking-cli.test.ts).

---

## Ringkasan

- Jaga kode tetap bersih dan terawat memakai prinsip [clean code](../../../05-lampiran/glosarium.md#clean-code) dan [refactoring](../../../05-lampiran/glosarium.md#refactoring) terukur (penamaan jelas, fungsi pendek early return, serta keseimbangan [DRY](../../../05-lampiran/glosarium.md#dry), [KISS](../../../05-lampiran/glosarium.md#kiss), dan [YAGNI](../../../05-lampiran/glosarium.md#yagni)).
- Manfaatkan structural typing TypeScript untuk menegakkan kelima prinsip **[SOLID](../../../05-lampiran/glosarium.md#solid)** tanpa boilerplate kaku sambil menghindari jebakan mutable global [Singleton](../../../05-lampiran/glosarium.md#singleton) di atas event loop tunggal Node.js.
- Kenali bagaimana keluarga [design pattern](../../../05-lampiran/glosarium.md#design-pattern) ([Factory](../../../05-lampiran/glosarium.md#factory), [Builder](../../../05-lampiran/glosarium.md#builder), [Adapter](../../../05-lampiran/glosarium.md#adapter), [Decorator](../../../05-lampiran/glosarium.md#decorator), [Facade](../../../05-lampiran/glosarium.md#facade), [Strategy](../../../05-lampiran/glosarium.md#strategy), [Observer](../../../05-lampiran/glosarium.md#observer), [Template Method](../../../05-lampiran/glosarium.md#template-method), [Chain of Responsibility](../../../05-lampiran/glosarium.md#chain-of-responsibility)) langsung membentuk blok fondasi NestJS di Bagian II.

---

## Referensi resmi

- [NestJS Documentation — Overview, Controllers, Providers & Modules](https://docs.nestjs.com/modules)
- [NestJS Documentation — Authentication Strategies (Passport), Middleware & Guards](https://docs.nestjs.com/guards)
- [TypeScript Handbook — Object Types, Structural Typing & Best Practices](https://www.typescriptlang.org/docs/handbook/2/objects.html)
- [Refactoring.Guru — Design Patterns in TypeScript & SOLID Principles](https://refactoring.guru/design-patterns/typescript)

---

← [15 · Unit testing & TDD dasar](../15-unit-testing-dan-tdd-dasar/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [17 · Mengenal framework & anatomi project](../../bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) →
