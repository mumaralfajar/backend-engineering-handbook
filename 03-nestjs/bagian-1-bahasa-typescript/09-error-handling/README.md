<!-- status:draft -->

# Modul 09 · Error handling

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±4 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan hierarki `Error` bawaan JavaScript/TypeScript beserta seluruh subclass standarnya (`TypeError`, `RangeError`, `SyntaxError`, `ReferenceError`) dan memahami bagaimana properti `name`, `message`, [stack trace](../../../05-lampiran/glosarium.md#stack-trace), serta `cause` bekerja saat objek error dibuat dan dilempar.
2. Menulis blok `try / catch / finally` secara tepat dengan tipe parameter `unknown` (aktifkan `useUnknownInCatchVariables` pada `strict: true`), melakukan narrowing berbasis `instanceof`, dan menghindari jebakan `return` atau `throw` di dalam `finally`.
3. Merancang custom domain error class yang mewarisi `Error`, menyematkan kode kesalahan mesin dan metadata bisnis yang aman dibaca, serta merangkai error antar-lapisan menggunakan opsi ES2022 `{ cause }` ([cause chaining](../../../05-lampiran/glosarium.md#cause-chaining)).
4. Menangani kegagalan asinkron pada `Promise` dan `async/await` secara aman agar tidak memicu [unhandled rejection](../../../05-lampiran/glosarium.md#unhandled-rejection) yang menghentikan proses Node.js 26 di production, termasuk penggunaan `Promise.allSettled` untuk batch webhook atau notifikasi parsial.
5. Memodelkan penolakan aturan bisnis yang rutin dengan pola `Result<T, E>` berbasis [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union) sehingga compiler memaksa pemanggil memeriksa kasus gagal sebelum mengakses nilai sukses.
6. Menerapkan deklarasi `using` dan `await using` dari standar [explicit resource management](../../../05-lampiran/glosarium.md#explicit-resource-management) (native di Node.js 26 dan TypeScript 7) untuk melepaskan lock reservasi, koneksi sementara, dan file handle secara deterministik bahkan ketika exception terjadi di tengah eksekusi.

---

## Konsep

Bayangkan malam akhir pekan di sistem reservasi multi-tenant yang melayani **salon-melati-rekaan** dan **studio-senja-rekaan**. Sebuah permintaan masuk ke endpoint pemesanan slot: pelanggan ingin memesan sesi perawatan 60 menit pada pukul 19.00, sistem harus memverifikasi saldo deposit lewat gateway pembayaran eksternal, mengunci slot kalender agar tidak dipesan dua pelanggan bersamaan, lalu mengirim konfirmasi WhatsApp. Sepanjang alur tersebut, tiga kategori masalah sangat mungkin terjadi pada waktu yang bersamaan:

1. **Kesalahan alur bisnis yang wajar dan rutin terjadi**: slot pukul 19.00 baru saja habis dua detik lalu, atau pelanggan memasukkan durasi `0` menit. Ini bukan kerusakan infrastruktur; aplikasi harus tetap responsif dan memberi tahu klien dengan status yang jelas.
2. **Gangguan infrastruktur atau integrasi eksternal**: socket gateway pembayaran terputus, timeout DNS ke layanan notifikasi, atau disk penuh saat menulis audit log. Alur kerja terhenti dan sistem harus membungkus penyebab rendahnya tanpa membocorkan detail sensitif ke luar.
3. **Bug pemrograman**: memanggil method pada nilai yang keliru akibat kontrak asinkron tidak terawaikan dengan benar, atau lupa melepaskan kunci slot saat terjadi error sehingga slot terkunci selamanya hingga server di-restart.

Jika pengembang mencampur ketiga situasi itu dalam `try/catch` yang serampangan—misalnya menelan error begitu saja, melempar string mentah `throw "gagal"`, atau membiarkan `Promise` melayang tanpa `await`—maka sistem backend berubah menjadi bom waktu. Di Node.js modern, satu saja promise rejection yang tidak ditangani langsung meruntuhkan seluruh proses server dan memutus puluhan koneksi pelanggan lain yang sedang aktif.

```
Masalah dalam alur pemesanan slot (salon-melati-rekaan / studio-senja-rekaan)
   │
   ├──► Kegagalan domain rutin (slot penuh, durasi 0)
   │       └─► Pola Result<T, E> (return nilai terstruktur, 0 stack trace overhead)
   │
   ├──► Gangguan infrastruktur / batas integrasi (gateway timeout, JSON rusak)
   │       └─► Custom Error + { cause } chaining ─► Ditangkap boundary / ExceptionFilter
   │
   └──► Kebocoran resource saat tengah transaksi gagal (lock slot, stream, koneksi)
           └─► Deklarasi using / await using (Symbol.dispose / Symbol.asyncDispose)
```

### 1. Anatomi `Error` dan subclass bawaan

Di JavaScript dan TypeScript, segala hal secara runtime memang bisa dilempar dengan kata kunci `throw`—angka `throw 404`, teks `throw "error"`, atau objek biasa `throw { code: 500 }`. Namun praktik tersebut menghancurkan diagnostik karena hanya turunan `Error` yang menangkap [stack trace](../../../05-lampiran/glosarium.md#stack-trace) pada saat konstruktornya dipanggil. Properti utama objek `Error` meliputi:

- `name`: nama kelas error sebagai string, misalnya `"Error"`, `"TypeError"`, atau nama custom class Anda sendiri (`"BookingDomainError"`).
- `message`: pesan human-readable yang menjelaskan apa yang salah.
- `stack`: snapshot tumpukan pemanggilan fungsi (call stack) dari titik konstruksi hingga entrypoint; sangat berharga untuk debugging server log, tetapi wajib disembunyikan dari respons API ke pengguna akhir.
- `cause` (standar ES2022+): nilai penyebab asli yang diteruskan via argumen kedua `new Error(pesan, { cause })`.

Selain `Error` dasar, runtime menyediakan subclass standar yang masing-masing membawa makna spesifik:

| Class | Kapan dipakai atau muncul otomatis | Contoh di backend reservasi |
|---|---|---|
| `Error` | Kesalahan umum yang tidak masuk kategori lain | Basis penurunan custom domain error class |
| `TypeError` | Tipe nilai tidak sesuai operasi atau gagal `fetch` jaringan | Gateway mengembalikan tipe non-objek atau koneksi `fetch` putus |
| `RangeError` | Angka di luar rentang valid atau panjang array ilegal | Durasi layanan negatif, indeks paginasi `-5`, jumlah rekursi berlebih |
| `SyntaxError` | Penguraian sintaks gagal (paling sering `JSON.parse`) | Webhook pembayaran mengirim payload JSON terpotong |
| `ReferenceError` | Mengakses variabel yang tidak dideklarasikan (dicegah `tsc` saat kompilasi) | Hanya muncul pada kode JS mentah atau integrasi dinamis rusak |
| `AggregateError` | Membungkus banyak kegagalan sekaligus (dipakai `Promise.any`) | Semua mirror gateway pembayaran eksternal gagal bersamaan |

Dalam TypeScript modern dengan target `"target": "esnext"` dan `"lib": ["esnext"]` pada TypeScript 7 (`tsgo`), properti `cause` bertipe `unknown` sudah tersedia secara penuh pada deklarasi tipe `ErrorOptions` tanpa perlu polyfill atau flag tambahan.

### 2. Blok `try / catch / finally` dan `catch (err: unknown)`

Secara historis, TypeScript memberi tipe `any` pada parameter di blok `catch (err)` karena di JavaScript siapa pun bisa melempar nilai bertipe apa saja. Akibatnya, menulis `err.message.toUpperCase()` tidak pernah diperingatkan compiler, lalu meledak di production dengan `TypeError: Cannot read properties of undefined` ketika ada library pihak ketiga yang melempar string atau `undefined`.

Sejak TypeScript 4.4 dan tetap menjadi standar baku di TypeScript 7 di bawah `"strict": true`, opsi `useUnknownInCatchVariables` aktif otomatis. Parameter `catch (err)` bertipe `unknown`. Artinya, Anda tidak boleh langsung membaca `err.message` atau `err.stack` sebelum melakukan penyempitan tipe (narrowing):

1. Periksa `if (err instanceof BookingDomainError)` terlebih dahulu jika ingin membaca properti khusus domain seperti `err.kode`.
2. Periksa `else if (err instanceof Error)` untuk mengakses `err.name`, `err.message`, dan `err.cause` secara aman.
3. Siapkan cabang fallback, misalnya `String(err)`, apabila ada kode eksternal yang melempar string atau angka mentah.

Sementara itu, blok `finally` dijamin berjalan sesudah blok `try` selesai maupun setelah blok `catch` selesai menangani error—bahkan jika di dalam `try` atau `catch` terdapat pernyataan `return` atau `throw`. Namun ada satu aturan keras: jangan pernah menulis `return` atau `throw` baru di dalam blok `finally`, karena keduanya akan menimpa nilai balik atau membatalkan exception yang sedang bergerak naik dari `try`/`catch`. Gunakan `finally` murni untuk pembersihan, atau lebih baik lagi gantikan pola manual `try / finally` yang mudah lupa dengan deklarasi `using` dan `await using`.

### 3. Custom error class dan `cause` chaining

Saat membangun aplikasi berlapis (controller → service → integration gateway), kesalahan tingkat rendah seperti `TypeError: fetch failed` tidak cukup menjelaskan konteks bisnis bagi engineer yang sedang piket on-call. Mereka perlu tahu tiga hal: operasi bisnis mana yang gagal, di tenant mana kejadiannya, dan apa akar masalah tingkat rendahnya.

Untuk mewarisi `Error` secara bersih di TypeScript modern (`target: esnext` / `es2022+` dan Node.js 26):

```ts
export class BookingDomainError extends Error {
  readonly kode: string;

  constructor(kode: string, pesan: string, cause?: unknown) {
    super(pesan, { cause });
    this.name = 'BookingDomainError';
    this.kode = kode;
  }
}
```

Perhatikan tiga hal penting pada desain di atas:

- `this.name = 'BookingDomainError'` disetel eksplisit agar saat log serialisasi mencetak nama kelas domain alih-alih string generik `"Error"`.
- Mengoper `{ cause }` ke `super(pesan, { cause })` menjaga jejak rantai penyebab tetap utuh tanpa menimpa pesan tingkat tinggi dengan pesan tingkat rendah. Logger terstruktur seperti Pino atau Winston di NestJS secara otomatis menelusuri properti `err.cause` secara rekursif saat menulis JSON log ke sistem observability.
- Kode kesalahan `kode` bertipe string literal atau string terkontrol memudahkan lapisan HTTP NestJS menerjemahkan error domain menjadi HTTP status code yang konsisten (misalnya `409 Conflict` atau `502 Bad Gateway`) tanpa mencocokkan string pesan manusia yang rentan berubah karena revisi copywriting.

> [!IMPORTANT]
> **Di production:** Jangan pernah menyalin `err.message` dari `cause` infrastruktur maupun `err.stack` ke payload respons HTTP klien eksternal. Catat rantai penuh `cause` dan stack trace di server log terstruktur memakai correlation ID request, sementara kirimkan ke klien hanya kode error stabil (`PEMBAYARAN_TERTUNDA`) dan pesan yang aman dibaca pengguna.

### 4. Error di Promise, `async/await`, dan ancaman Unhandled Rejection

Kode sinkron melempar error ke call stack saat itu juga. Sebaliknya, fungsi `async` selalu mengembalikan `Promise`. Setiap `throw` di dalam fungsi `async` otomatis mengubah status `Promise` tersebut menjadi `rejected`. Konsekuensinya sangat tajam di runtime Node.js 26:

1. **Lupa `await` di dalam `try/catch`**: menulis `try { return simpanAuditAsync(); } catch (e) { ... }` (tanpa `await`) membuat `try` selesai seketika saat promise masih berjalan. Jika `simpanAuditAsync()` gagal 20 milidetik kemudian, blok `catch` di sekitarnya sama sekali tidak akan menangkapnya! Untuk mengembalikan promise yang ingin ditangkap oleh blok `catch` fungsi pemanggil, selalu tulis `return await simpanAuditAsync();`.
2. **Fire-and-forget tanpa `.catch()`**: memanggil fungsi async tanpa `await` (misalnya kirim notifikasi email di latar belakang) dan lupa menempelkan `.catch(err => logger.error(err))` akan menghasilkan [unhandled rejection](../../../05-lampiran/glosarium.md#unhandled-rejection). Sejak Node.js 15 ke atas—termasuk Node.js 26 yang dipakai di jalur ini—perilaku default flag `--unhandled-rejections` adalah **`throw`**, artinya proses Node.js keluar dengan exit code non-nol dan langsung crash.
3. **`Promise.all` versus `Promise.allSettled`**: ketika mengirim notifikasi pengingat jadwal ke 100 pelanggan **studio-senja-rekaan** sekaligus, `Promise.all` akan langsung gugur (fail-fast) pada detik pertama satu nomor gagal, sehingga 99 hasil lain sulit diaudit mana yang berhasil dan mana yang gagal. Gunakan `Promise.allSettled` untuk menerima array objek berstatus `'fulfilled'` (`value`) atau `'rejected'` (`reason`) bagi seluruh item agar batch tetap tuntas dan item gagal bisa dikirim ke antrean ulang (retry queue).

### 5. Pola `Result<T, E>` (Either) vs `throw`

Mengapa tidak selalu menggunakan `throw` untuk segala kegagalan? Setiap kali `new Error()` dipanggil, runtime V8 harus merekam call stack frame—operasi yang ratusan kali lebih lambat dibanding membuat objek biasa, sekaligus menandakan kepada pembaca kode bahwa situasi tersebut tidak terduga (exceptional). Padahal, pada sistem reservasi, kasus seperti "slot sudah terisi penuh" atau "durasi melebihi jam buka" terjadi puluhan kali per jam sebagai bagian normal aturan bisnis.

Di TypeScript, kita tidak membutuhkan library pihak ketiga besar hanya untuk menikmati keamanan tipe fungsional. Cukup definisikan [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union) sederhana dengan properti pembeda literal boolean `ok`:

```ts
export type Result<T, E> =
  | { readonly ok: true; readonly nilai: T }
  | { readonly ok: false; readonly error: E };
```

Keuntungan praktis desain ini bagi kode TypeScript 7 sangat besar:

- **Tanda tangan fungsi jujur (explicit failure path)**: pembaca fungsi `pesanSlotLayanan(...): Result<..., ErrorSlot>` langsung tahu fungsi ini tidak melempar domain error sembunyi-sembunyi; semua kemungkinan kegagalan bisnis tertulis eksplisit di tipe kembaliannya (`'DURASI_INVALID' | 'SLOT_PENUH'`).
- **Compiler memaksa pengecekan**: Anda tidak mungkin mengakses `hasil.nilai` sebelum menulis `if (hasil.ok)`. TypeScript akan menolak kompilasi karena `nilai` hanya ada pada cabang `ok: true`.
- **Pembagian batas yang jernih**: gunakan `Result<T, E>` untuk penolakan aturan domain yang diharapkan terjadi pada alur normal, dan gunakan `throw` (`BookingDomainError` beserta `cause`) untuk kegagalan luar biasa seperti putus koneksi database, korupsi data, atau invariant sistem yang rusak.

### 6. Explicit Resource Management: `using` dan `await using`

Sebelum standar ECMAScript Explicit Resource Management hadir, melepaskan resource di Node.js dan TypeScript selalu mengandalkan blok `try / finally` manual yang verbose dan rawan terlupakan saat fungsi punya banyak cabang `return`. Kini, Node.js 26 mendukung `using` dan `await using` secara native langsung pada runtime V8, dan TypeScript 7 (`tsc` dengan `"target": "esnext"`, `"lib": ["esnext"]`) memeriksanya secara statis pada tipe `Disposable` dan `AsyncDisposable`.

Bagaimana kontraknya bekerja?

- Suatu objek menjadi `Disposable` jika ia mengimplementasikan method bernama simbol `[Symbol.dispose](): void`. Saat variabel dideklarasikan dengan `using kunci = ...`, begitu eksekusi meninggalkan blok lexical tempat `kunci` hidup—baik melalui akhir blok normal, `return`, `break`, maupun `throw Error`—runtime otomatis memanggil `kunci[Symbol.dispose]()` dalam urutan terbalik (LIFO, terakhir dibuka maka pertama dilepas).
- Untuk pembersihan asinkron—seperti menutup transaksi database, flush file stream, atau menutup koneksi socket antrean pesan—implementasikan `[Symbol.asyncDispose](): Promise<void>` agar memenuhi kontrak `AsyncDisposable`, lalu deklarasikan di dalam fungsi `async` atau top-level module ESM dengan `await using conn = ...`.
- Jika di dalam blok utama muncul error DAN saat proses pelepasan di `[Symbol.dispose]` juga melempar error kedua, runtime membungkus keduanya ke dalam **`SuppressedError`** bawaan JavaScript (berproperti `.error` dan `.suppressed`) agar informasi error utama tidak tertelan seperti yang dulu terjadi pada blok `finally`.

> [!WARNING]
> **Jebakan:** Fitur native `using` dan `await using` hanya berjalan bersih tanpa polyfill jika target kompilasi dan runtime sama-sama mendukungnya. Pada proyek Node.js 26 ESM dengan TypeScript 7, pastikan `"type": "module"` terpasang di `package.json`, serta `"target": "esnext"` dan `"lib": ["esnext"]` terpasang di `tsconfig.json`. Jika Anda menurunkan target kompilasi di bawah dukungan native, compiler harus menyisipkan helper runtime `__addDisposableResource` yang melanggar flag `"erasableSyntaxOnly": true`.

> [!NOTE]
> **Yang baru di versi berikutnya:** Pada NestJS 11 yang berjalan di atas Node.js 26 dan TypeScript 7, exception yang tidak ditangani di controller atau service bermuara pada [exception filter](../../../05-lampiran/glosarium.md#exception-filter) global, sementara hook shutdown aplikasi seperti `OnModuleDestroy` mulai berpadu alami dengan objek `AsyncDisposable` untuk menghentikan worker antrean tanpa koneksi menggantung saat deployment zero-downtime.

---

## Praktik

Pada bagian praktik ini kita membangun modul inti penanganan error untuk sistem reservasi gabungan **salon-melati-rekaan** dan **studio-senja-rekaan** pada jalur TypeScript 7 + Node.js 26 native `.ts` execution.

Struktur folder latihan berada di `03-nestjs/bagian-1-bahasa-typescript/09-error-handling/kode/`.

Konfigurasi `package.json` minimal yang memicu Node.js 26 test runner bawaan dan TypeScript 7 typechecker:

```json
{
  "name": "belajar-modul-09-error-handling",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-error.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi `tsconfig.json` yang mengaktifkan pemeriksaan null dan catch `unknown` ketat serta native `esnext` tanpa memancarkan helper yang melanggar era strip-types Node 26:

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

### Kode utama: `src/penanganan-error.ts`

Perhatikan bagaimana satu modul tunggal memisahkan batas tanggung jawab dengan rapi: `BookingDomainError` dengan `cause` chaining, pola `Result<T, E>` untuk validasi reservasi, fungsi helper narrowing `unknown`, pemrosesan batch webhook dengan `Promise.allSettled`, serta resource lock sinkron (`Disposable`) dan koneksi asinkron (`AsyncDisposable`).

```ts
// File: src/penanganan-error.ts
// 1. Custom domain error class mewarisi Error + ES2022 cause chaining
export class BookingDomainError extends Error {
  readonly kode: string;

  constructor(kode: string, pesan: string, cause?: unknown) {
    super(pesan, { cause });
    this.name = 'BookingDomainError';
    this.kode = kode;
  }
}

// 2. Discriminated union Result/Either pattern untuk penolakan domain rutin
export type Result<T, E> =
  | { readonly ok: true; readonly nilai: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(nilai: T): Result<T, never> {
  return { ok: true, nilai };
}

export function gagal<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export interface ErrorSlot {
  readonly kode: 'DURASI_INVALID' | 'SLOT_PENUH';
  readonly pesan: string;
}

export function pesanSlotLayanan(
  sisaSlot: number,
  durasiMenit: number,
): Result<{ readonly sisaBaru: number }, ErrorSlot> {
  if (!Number.isInteger(durasiMenit) || durasiMenit <= 0) {
    return gagal({ kode: 'DURASI_INVALID', pesan: 'Durasi wajib bilangan bulat > 0.' });
  }
  if (sisaSlot <= 0) {
    return gagal({ kode: 'SLOT_PENUH', pesan: 'Slot layanan pada jam tersebut sudah penuh.' });
  }
  return ok({ sisaBaru: sisaSlot - 1 });
}

// 3. Narrowing 'unknown' dalam catch block agar aman tipe
export function ekstrakPesanError(err: unknown): string {
  if (err instanceof BookingDomainError) {
    const penyebab = err.cause instanceof Error ? ` <- ${err.cause.message}` : '';
    return `[${err.kode}] ${err.message}${penyebab}`;
  }
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  return `Non-Error dilempar: ${String(err)}`;
}

// 4. Async Promise error handling & allSettled (menghindari unhandled rejection)
export async function prosesBatchWebhook(
  daftarId: readonly string[],
): Promise<{ readonly sukses: number; readonly gagal: number }> {
  const hasil = await Promise.allSettled(
    daftarId.map(async (id) => {
      if (id.startsWith('ERR-')) {
        throw new BookingDomainError('WEBHOOK_GAGAL', `Gagal kirim ${id}`, new RangeError('Payload invalid'));
      }
      return `OK:${id}`;
    }),
  );

  let sukses = 0;
  let totalGagal = 0;
  for (const item of hasil) {
    if (item.status === 'fulfilled') sukses++;
    else totalGagal++;
  }
  return { sukses, gagal: totalGagal };
}

// 5. Explicit Resource Management (using / await using) — dijalankan native oleh Node.js 26
export function buatKunciBookingSync(
  namaKunci: string,
  jejak: string[],
): Disposable & { catat(pesan: string): void } {
  jejak.push(`ACQUIRE_SYNC:${namaKunci}`);
  return {
    catat(pesan: string) {
      jejak.push(`WORK:${pesan}`);
    },
    [Symbol.dispose]() {
      jejak.push(`RELEASE_SYNC:${namaKunci}`);
    },
  };
}

export function buatKoneksiAsync(
  nama: string,
  jejak: string[],
): AsyncDisposable & { kirimAsync(teks: string): Promise<void> } {
  jejak.push(`OPEN_ASYNC:${nama}`);
  return {
    async kirimAsync(teks: string) {
      await Promise.resolve();
      jejak.push(`SEND_ASYNC:${teks}`);
    },
    async [Symbol.asyncDispose]() {
      await Promise.resolve();
      jejak.push(`CLOSE_ASYNC:${nama}`);
    },
  };
}
```

### Entrypoint CLI dan demonstrasi perilaku: `src/cli-error.ts`

```ts
// File: src/cli-error.ts
import {
  BookingDomainError,
  buatKoneksiAsync,
  buatKunciBookingSync,
  ekstrakPesanError,
  pesanSlotLayanan,
  prosesBatchWebhook,
} from './penanganan-error.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Error Handling TS ===');

// 1. Custom Error + cause chaining + catch (unknown) narrowing
try {
  try {
    throw new TypeError('Koneksi ke gateway pembayaran putus');
  } catch (penyebab) {
    throw new BookingDomainError('PEMBAYARAN_TERTUNDA', 'Verifikasi pembayaran gagal', penyebab);
  }
} catch (err: unknown) {
  console.log(`Cause chaining=${ekstrakPesanError(err)}`);
}

// 2. Promise.allSettled bebas unhandled rejection
const batch = await prosesBatchWebhook(['MLT-01', 'ERR-02', 'SNJ-03']);
console.log(`Batch Promise.allSettled: sukses=${batch.sukses}, gagal=${batch.gagal}`);

// 3. Explicit Resource Management: using (sync) & await using (async) walau dilempar error!
const jejakSync: string[] = [];
try {
  using kunci = buatKunciBookingSync('SLOT-14', jejakSync);
  kunci.catat('TANDAI_TERISI');
  throw new Error('Simulasi gangguan tengah transaksi');
} catch {
  jejakSync.push('CAUGHT');
}
console.log(`Using sync walau error=${jejakSync.join(' -> ')}`);

const jejakAsync: string[] = [];
{
  await using conn = buatKoneksiAsync('WA-NOTIF', jejakAsync);
  await conn.kirimAsync('KONFIRMASI_MLT');
}
console.log(`Await using async=${jejakAsync.join(' -> ')}`);

// 4. Discriminated Union Result pattern
const rOk = pesanSlotLayanan(4, 60);
const rFail = pesanSlotLayanan(0, 60);
console.log(
  `Result OK=${rOk.ok ? rOk.nilai.sisaBaru : rOk.error.kode} | Gagal=${rFail.ok ? rFail.nilai.sisaBaru : rFail.error.kode}`,
);
```

### Pengujian unit otomatis: `test/penanganan-error.test.ts`

```ts
// File: test/penanganan-error.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BookingDomainError,
  buatKoneksiAsync,
  buatKunciBookingSync,
  ekstrakPesanError,
  pesanSlotLayanan,
  prosesBatchWebhook,
} from '../src/penanganan-error.ts';

describe('penanganan-error Modul 09', () => {
  it('ekstrakPesanError memformat custom error beserta cause berantai', () => {
    const err = new BookingDomainError('E_TEST', 'Gagal test', new RangeError('Diluar batas'));
    assert.equal(ekstrakPesanError(err), '[E_TEST] Gagal test <- Diluar batas');
    assert.equal(ekstrakPesanError('teks mentah'), 'Non-Error dilempar: teks mentah');
  });

  it('using dan await using melepaskan resource deterministik saat error terjadi', async () => {
    const syncLog: string[] = [];
    assert.throws(() => {
      using k = buatKunciBookingSync('S1', syncLog);
      k.catat('A');
      throw new Error('boom');
    }, /boom/);
    assert.deepEqual(syncLog, ['ACQUIRE_SYNC:S1', 'WORK:A', 'RELEASE_SYNC:S1']);

    const asyncLog: string[] = [];
    {
      await using a = buatKoneksiAsync('C1', asyncLog);
      await a.kirimAsync('PING');
    }
    assert.deepEqual(asyncLog, ['OPEN_ASYNC:C1', 'SEND_ASYNC:PING', 'CLOSE_ASYNC:C1']);
  });

  it('pesanSlotLayanan mengembalikan Result sukses dan gagal secara type-safe', async () => {
    const ok = pesanSlotLayanan(3, 45);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.nilai.sisaBaru, 2);

    const err = pesanSlotLayanan(0, 45);
    assert.equal(err.ok, false);
    if (!err.ok) assert.equal(err.error.kode, 'SLOT_PENUH');

    const batch = await prosesBatchWebhook(['OK-1', 'ERR-1']);
    assert.deepEqual(batch, { sukses: 1, gagal: 1 });
  });
});
```

Jalankan pemeriksaan typecheck, build, test, dan CLI langsung dari folder `kode/`:

```powershell
npm install
npm run typecheck
npm test
npm start
```

Output yang dihasilkan oleh `node ./src/cli-error.ts`:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Error Handling TS ===
Cause chaining=[PEMBAYARAN_TERTUNDA] Verifikasi pembayaran gagal <- Koneksi ke gateway pembayaran putus
Batch Promise.allSettled: sukses=2, gagal=1
Using sync walau error=ACQUIRE_SYNC:SLOT-14 -> WORK:TANDAI_TERISI -> RELEASE_SYNC:SLOT-14 -> CAUGHT
Await using async=OPEN_ASYNC:WA-NOTIF -> SEND_ASYNC:KONFIRMASI_MLT -> CLOSE_ASYNC:WA-NOTIF
Result OK=3 | Gagal=SLOT_PENUH
```

Perhatikan baris `Using sync walau error`: `RELEASE_SYNC:SLOT-14` dieksekusi otomatis **sebelum** blok `catch` mencatat `'CAUGHT'`. Tidak ada kebocoran lock slot meski transaksi melempar exception di baris tengah.

---

## Konvensi & best practice production

1. **Aktifkan `strict: true` (otomatis `useUnknownInCatchVariables`)**: jangan pernah melonggarkan variabel `catch` ke `any`. Gunakan satu helper parser terpusat seperti `ekstrakPesanError(err: unknown)` atau type guard khusus agar seluruh aplikasi memperlakukan error secara konsisten.
2. **Pisahkan domain error stabil vs detail teknis**: setiap custom error yang naik sampai lapisan HTTP harus membawa properti `kode` yang deterministik dan aman dipetakan menjadi status HTTP (`400`, `404`, `409`, `502`). Simpan objek penyebab asli pada properti `cause` untuk ditulis ke observability log internal, bukan dikirim dalam JSON respons publik.
3. **Wajibkan `Result<T, E>` di service domain murni, gunakan `throw` untuk boundary teknis**: aturan seperti slot habis, saldo kurang, atau kupon kedaluwarsa adalah alur normal dan jauh lebih jelas dinyatakan sebagai `Result<T, E>`. Sebaliknya, kesalahan konfigurasi, putus jaringan, atau kegagalan database tetap menggunakan exception berantai `{ cause }`.
4. **Hapus fire-and-forget liar di proses asinkron**: setiap `Promise` yang sengaja tidak ditunggu memakai `await` (misalnya trigger webhook asinkron atau pencatatan metrik) wajib memakai `void tugasAsync().catch(...)` dengan handler logger terstruktur dan aturan ESLint `no-floating-promises` yang aktif pada CI.
5. **Adopsi `using` / `await using` untuk resource lokal**: saat menulis penguncian memori jangka pendek, file descriptor sementara, atau transaksi database uji, bungkus dalam interface `Disposable` / `AsyncDisposable` agar cleanup tidak pernah terlewat oleh cabang early `return`.

---

## Kesalahan umum (anti-pattern)

### 1. Menelan error secara diam-diam (silent swallowing)

```ts
// SALAH: aplikasi tampak baik-baik saja padahal reservasi tidak tersimpan
try {
  await simpanReservasi(data);
} catch {
  // dibiarkan kosong atau hanya console.log('error') tanpa konteks
}
```

Ketika `catch` dibiarkan kosong atau hanya mencetak `"terjadi error"` tanpa melempar ulang maupun mengembalikan status gagal, pemanggil mengira penyimpanan sukses. Di sistem pembayaran atau booking, bug semacam ini menyebabkan pelanggan menerima konfirmasi padahal datanya hilang. Minimal selalu log dengan `cause` lalu kembalikan `Result` gagal atau lempar ulang custom error terbungkus.

### 2. Melempar nilai non-`Error` (`throw 'SLOT_PENUH'`)

```ts
// SALAH: tidak punya stack trace, rusak di instanceof Error, membingungkan APM
throw 'SLOT_PENUH';
```

String atau objek literal biasa tidak membawa [stack trace](../../../05-lampiran/glosarium.md#stack-trace), tidak terbaca oleh middleware pelaporan bug seperti Sentry atau OpenTelemetry dengan baik, dan memaksa kode penangkap memeriksa terlalu banyak kemungkinan tipe. Selalu lempar instance `Error` atau turunannya jika memang perlu melempar exception, atau kembalikan `gagal({ kode: 'SLOT_PENUH', ... })` lewat pola `Result`.

### 3. Lupa `await` sebelum `return` di dalam blok `try`

```ts
// SALAH: catch tidak pernah terpanggil bila kirimWebhookAsync() reject!
async function prosesAman(): Promise<void> {
  try {
    return kirimWebhookAsync();
  } catch (err: unknown) {
    catatGagal(err);
  }
}
```

Jika sebuah fungsi `async` mengembalikan `Promise` langsung lewat `return kirimWebhookAsync()`, fungsi tersebut langsung keluar dari blok `try` sebelum promise diselesaikan. Penolakan yang terjadi belakangan melompati `catch` sepenuhnya. Tulis `return await kirimWebhookAsync();` setiap kali promise harus ditangkap oleh blok `try` di fungsi yang sama.

### 4. Memakai `Promise.all` saat kegagalan parsial masih boleh berlanjut

Jika Anda mengirim email konfirmasi ke lima cabang **salon-melati-rekaan** memakai `Promise.all` dan satu alamat cabang bermasalah, error langsung membatalkan proses menunggu empat permintaan lain dan Anda kehilangan ringkasan status per cabang. Untuk pekerjaan independen per item, pilih `Promise.allSettled` agar kegagalan satu item terisolasi rapi dalam status `'rejected'`.

---

## Di dunia nyata

Dalam arsitektur **NestJS 11** di backend production nyata, seluruh teori modul ini langsung muncul dalam alur harian antar-lapisan:

1. **Service & Domain layer**: metode layanan seperti validasi jadwal **studio-senja-rekaan** mengembalikan `Result<BookingSukses, ErrorDomain>` untuk kondisi bisnis rutin, atau melempar custom `BookingDomainError` dengan `{ cause }` apabila adaptor Prisma/PostgreSQL gagal karena deadlock atau timeout.
2. **HTTP & GraphQL boundary ([exception filter](../../../05-lampiran/glosarium.md#exception-filter))**: NestJS menyediakan kelas seperti `HttpException` dan `@Catch()` global `ExceptionFilter`. Filter global membaca `err: unknown`: jika ia `BookingDomainError`, filter memetakan `err.kode` menjadi status `409 Conflict` atau `422 Unprocessable Entity` dengan respons JSON RFC 9457 (Problem Details), mencatat `err.cause` serta stack trace ke log server internal, dan memastikan pesan error database mentah tidak pernah sampai ke browser pengguna.
3. **Graceful shutdown & observability**: hook Node.js 26 `process.on('unhandledRejection', ...)` dipasang bersama `app.enableShutdownHooks()` sebagai jaring pengaman terakhir agar setiap bug promise liar tercatat di sistem logging sebelum pod kontainer restart dengan bersih.

---

## Latihan

Uji pemahaman Anda dengan empat latihan mandiri yang strukturnya selaras dengan skrip verifikasi otomatis (`uji.ps1`). Seluruh solusi referensi tersedia sebagai bahan pembanding setelah Anda mencoba sendiri.

1. **Latihan 1 — Custom error & cause chaining (`StudioGatewayError`)**: Buat class `StudioGatewayError` yang mewarisi `Error`, menyimpan properti `readonly kode: string`, dan meneruskan `{ cause }` ke konstruktor induk. Implementasikan fungsi `panggilDenganPenyebab()` yang menangkap `RangeError` dan melempar ulang `StudioGatewayError` dengan kode `'TIMEOUT_GATEWAY'` yang membungkus penyebab aslinya.
   *Kriteria selesai:* properti `name === 'StudioGatewayError'`, `kode === 'TIMEOUT_GATEWAY'`, dan `err.cause instanceof RangeError` lolos pengujian unit (`node --test`). Pembanding: [Latihan 1](./solusi/latihan-1/custom-error-cause.ts) dan [test latihan 1](./solusi/latihan-1/custom-error-cause.test.ts).

2. **Latihan 2 — Agregasi batch bebas unhandled rejection (`Promise.allSettled`)**: Tulis fungsi `ringkasNotifAsync(daftar: readonly string[])` yang memproses seluruh item secara paralel dengan aturan item `'BAD'` melempar `Error`. Kembalikan objek `{ berhasil, ditolak }` tanpa membiarkan promise gagal menggagalkan proses secara keseluruhan.
   *Kriteria selesai:* masukan `['A', 'BAD', 'B']` menghasilkan `{ berhasil: 2, ditolak: 1 }` tanpa memicu `unhandledRejection`. Pembanding: [Latihan 2](./solusi/latihan-2/src/promise-allsettled.ts) dan [test latihan 2](./solusi/latihan-2/test/promise-allsettled.test.ts).

3. **Latihan 3 — Resource cleanup deterministik dengan `using` & `await using`**: Buat dua helper transaksi untuk pencatatan `string[]`: `jalankanDenganKunci(jejak, harusGagal)` memakai `using` (`Symbol.dispose`), dan `jalankanAsyncDispose(jejak)` memakai `await using` (`Symbol.asyncDispose`). Buktikan bahwa saat `harusGagal = true` memicu exception di dalam blok `using`, penanda `'DISPOSED'` tetap tercatat ke `jejak` sebelum pemanggil menangkap error.
   *Kriteria selesai:* kedua fungsi mengembalikan jejak urutan lengkap `'MASUK' -> 'DISPOSED'` dan `'KERJA_ASYNC' -> 'ASYNC_DISPOSED'`. Pembanding: [Latihan 3](./solusi/latihan-3/src/using-explicit-resource.ts) dan [test latihan 3](./solusi/latihan-3/test/using-explicit-resource.test.ts).

4. **Latihan 4 — Program CLI dengan pola `Result<T, E>` (`result-booking-cli`)**: Implementasikan fungsi `pesanSlot(sisa, durasi)` yang mengembalikan `Result<{ sisaBaru: number }, { kode: 'DURASI_INVALID' | 'SLOT_PENUH'; pesan: string }>`, lalu bungkus menjadi skrip CLI yang membaca dua argumen CLI (`sisa` dan `durasi`).
   *Kriteria selesai:* input `4 60` mencetak `RESERVASI_OK sisa=3` dengan exit code `0`, sedangkan input `0 60` mencetak kode gagal `'SLOT_PENUH'` dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/result-booking-cli.ts) dan [test latihan 4](./solusi/latihan-4/test/result-booking-cli.test.ts).

---

## Ringkasan

- `Error` dan subclass standarnya (`TypeError`, `RangeError`, `SyntaxError`, `AggregateError`) adalah satu-satunya cara bersih untuk membawa `name`, `message`, [stack trace](../../../05-lampiran/glosarium.md#stack-trace), dan properti rantai `{ cause }` saat exception terjadi.
- Gunakan `catch (err: unknown)` (default pada TypeScript `strict: true`) lalu lakukan narrowing berurutan lewat `instanceof` sebelum membaca properti apa pun, dan jauhkan `return`/`throw` baru dari blok `finally`.
- Bungkus error infrastruktur memakai custom domain error beserta `{ cause }` agar lapisan observability mendapat konteks bisnis dan penyebab aslinya sekaligus, tanpa membocorkan detail internal ke klien API.
- Hindari [unhandled rejection](../../../05-lampiran/glosarium.md#unhandled-rejection) yang mematikan Node.js 26 dengan selalu menggunakan `return await` di dalam `try`, memasang `.catch(...)` pada tugas latar belakang, dan memakai `Promise.allSettled` untuk batch independen.
- Pisahkan kegagalan bisnis rutin menggunakan `Result<T, E>` bertipe [discriminated union](../../../05-lampiran/glosarium.md#discriminated-union), serta manfaatkan `using` dan `await using` agar pelepasan resource selalu deterministik.

---

## Referensi resmi

- [MDN Web Docs — Error & Exception handling](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error)
- [MDN Web Docs — Error: cause](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/cause)
- [Node.js Documentation — Command-line API (`--unhandled-rejections`)](https://nodejs.org/api/cli.html#--unhandled-rejectionsmode)
- [TypeScript Handbook — Narrowing & Explicit Resource Management](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html#using-declarations-and-explicit-resource-management)
- [NestJS Documentation — Exception filters](https://docs.nestjs.com/exception-filters)

---

← [08 · OOP 2: inheritance, polymorphism & interface](../08-oop-inheritance-polymorphism-dan-interface/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [10 · Generics & null safety](../10-generics-dan-null-safety/README.md) →
