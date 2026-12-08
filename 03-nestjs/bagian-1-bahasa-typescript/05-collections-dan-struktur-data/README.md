<!-- status:draft -->
# Modul 05 · Collections & struktur data

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±5 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda diharapkan mampu:

1. Memakai [array](#array-dan-method-non-mutating-vs-mutating) beserta method dasarnya (`map`, `filter`, `reduce`, `find`, `some`, `every`) serta membedakan method non-mutating modern (`toSorted`, `toReversed`, `with`) dari jebakan `.sort()` default pada domain **salon-melati-rekaan** dan **studio-senja-rekaan**.
2. Mendefinisikan [tuple](../../../05-lampiran/glosarium.md#tuple) berlabel dan `readonly` di TypeScript untuk merepresentasikan paket layanan dengan tipe ketat tanpa deklarasi class tambahan.
3. Menghindari celah [prototype pollution](../../../05-lampiran/glosarium.md#prototype-pollution) pada object dictionary polos dengan memilih [Map](../../../05-lampiran/glosarium.md#map), [Set](../../../05-lampiran/glosarium.md#set), dan [WeakMap](../../../05-lampiran/glosarium.md#weakmap) sesuai kebutuhan siklus hidup data.
4. Menggunakan utility type `Record<K, V>`, `Partial<Record<K, V>>`, `readonly` array, serta `as const` secara efektif sekaligus memahami batas compile-time vs runtime-nya di TypeScript 7.
5. Mengoptimalkan loop agregasi dari kompleksitas [Big-O notation](../../../05-lampiran/glosarium.md#big-o) kuadratik `O(n^2)` menjadi `O(n)` dengan membangun indeks `Map` atau `Set`.

---

## Konsep

Di aplikasi NestJS yang dibangun di atas JavaScript dan runtime Node.js 26, hampir setiap payload HTTP masuk dan keluar sebagai JSON — berbentuk array maupun key-value object. Sering kali muncul godaan untuk memakai satu tipe struktur saja (`{}` atau `[]`) untuk seluruh kebutuhan pemodelan di layer bisnis. Namun di balik layar V8 engine, ada perbedaan mendasar antara object polos sebagai dictionary yang mewarisi rantai prototype JavaScript, `Map` dan `Set` yang dioptimalkan untuk operasi tambah-hapus dan key dinamis, serta batasan bahwa `readonly` dan `as const` di TypeScript murni hidup saat kompilasi — sama seperti seluruh anotasi tipe lain yang dihapus ketika Node.js 26 menjalankan type stripping.

Pengalaman memilih struktur data di runtime TypeScript sangat berpengaruh ketika layanan backend beralih dari sekadar endpoint CRUD sederhana menjadi mesin pemroses booking massal, kalkulator tarif multi-tenant, atau validator hak akses berkecepatan tinggi. Karena Node.js melayani ratusan permintaan secara konkuren pada satu event loop utama, satu operasi sinkron berulang `O(n^2)` di atas beberapa ribu entri sanggup memperlambat antrean event loop seluruh pengguna yang kebetulan mendarat di container yang sama. Memahami tata letak array di memori V8, mekanisme lookup hash pada `Map` dan `Set`, serta batas kontrak compile-time TypeScript membantu Anda merancang kode backend yang konsisten cepat dan aman.

### Analogi struktur data di operasional salon-melati-rekaan dan studio-senja-rekaan

Bayangkan sistem reservasi gabungan untuk **salon-melati-rekaan** dan **studio-senja-rekaan**:

- **Array `T[]` dan `readonly T[]`** mirip papan daftar antrean slot harian di meja resepsionis. Nomor slot urut `0, 1, 2`, dapat disaring dengan `.filter()`, dipetakan menjadi nominal rupiah lewat `.map()`, atau diurutkan tarifnya tanpa merusak papan asli menggunakan `.toSorted()`.
- **Tuple `[kode, tarifSen, durasiMenit]`** mirip kartu tiket layanan tercetak tetap yang tepat memuat tiga kolom berurutan dengan makna berbeda per posisi — kolom pertama selalu string kode, kolom kedua selalu angka minor unit sen, dan kolom ketiga selalu durasi menit.
- **Object `{}` vs `Map<K, V>`** mirip catatan tulis di atas formulir pre-printed vs map indeks khusus pelanggan. Menulis di atas object `{}` berarti formulir itu sudah membawa catatan bawaan tersembunyi di balik kertas (`toString`, `constructor`, `__proto__`); kalau pengguna mengetikkan nama key `"toString"`, lookup Anda terkecoh. `Map` memberi kanvas bersih khusus key-value tanpa warisan prototype.
- **`Set<string>`** mirip daftar ceklis layanan unik per cabang. Menambah kode yang sudah ada otomatis diabaikan sehingga mudah mencocokkan layanan apa saja yang tersedia bersamaan di salon dan studio.
- **`WeakMap<EntriBooking, Metadata>`** mirip stiker catatan rahasia berdaya tempel sementara yang melekat langsung di map booking fisik; begitu map booking tersebut dihancurkan setelah transaksi selesai dan memori dibebaskan garbage collector, stikernya ikut hilang otomatis tanpa meninggalkan kebocoran memori.

### Array dan method non-mutating vs mutating

[Array](../../../05-lampiran/glosarium.md#array) di JavaScript dan TypeScript berukuran dinamis dan mendukung komposisi deklaratif:

- `map`: memetakan setiap item ke bentuk baru dengan panjang sama.
- `filter`: menyaring item yang lolos kondisi ke dalam array baru.
- `reduce`: melipat seluruh array menjadi satu nilai atau struktur ringkasan (hindari mutasi object parameter berulang di dalam inner callback pada array besar — loop `for...of` sering jauh lebih jelas dan lebih cepat saat mengagregasi `Map`).
- `find` / `findIndex`: berhenti segera pada item pertama yang cocok, jauh lebih hemat dibanding `filter(...)[0]`.
- `some` / `every`: berhenti segera (short-circuit) untuk mengecek kondisi eksistensial maupun universal.

Ada dua jebakan besar bawaan `Array.prototype` di JavaScript yang terus memakan korban di kode produksi:

1. **Method `.sort()` tanpa argumen memutasi array asal DAN mengurutkan secara leksikografis (sebagai string)!** Memanggil `[35000000, 12000000, 9000000].sort()` akan menganggap `"12000000" < "35000000" < "9000000"` karena karakter `'9'` lebih besar dari `'3'`! Anda wajib menyertakan comparator numerik `(a, b) => a - b` sekaligus menghindari mutasi state array input milik request atau konfigurasi global.
2. **Method ES2023 non-mutating (`toSorted`, `toReversed`, `toSpliced`, `with`)** langsung mengembalikan salinan array baru dan membiarkan array asal tetap utuh! Karena kita menargetkan `"target": "es2024"` di TypeScript 7 dan Node.js 26, method ini sudah tersedia asli tanpa library eksternal.

Di balik layar V8 engine, mesin runtime menyimpan array JavaScript dalam beberapa representasi internal yang berubah secara dinamis mengikuti cara Anda memperlakukannya. Array bilangan bulat kecil rapat seperti `[100, 200, 300]` disimpan sebagai `PACKED_SMI_ELEMENTS` yang sangat hemat memori dan cepat diiterasi berurutan di cache L1 prosesor. Begitu Anda mencampurkan nilai desimal, string, atau membiarkan celah kosong dengan langsung mengisi `arr[1000] = x` ketika panjangnya masih 2 ("sparse array" / holey elements), V8 menurunkan representasi internal array menuju `HOLEY_ELEMENTS` atau bahkan `DICTIONARY_ELEMENTS` berbasis hash table yang jauh lebih lambat dibaca berulang. Karena itu, selalu pertahankan array tetap homogen, rapat tanpa celah kosong, dan hindari menghapus elemen di tengah dengan operator `delete arr[i]` yang meninggalkan lubang `undefined` di dalam array.

Tabel ringkas berikut merangkum kapan memakai tiap method array modern di service NestJS:

| Operasi kebutuhan | Method dianjurkan | Kompleksitas | Mutasi array asal | Catatan praktik terbaik |
| :--- | :--- | :--- | :--- | :--- |
| Transformasi 1-ke-1 | `.map(...)` | `O(n)` | Tidak | Cocok memetakan entri database menjadi DTO response |
| Saring daftar | `.filter(...)` | `O(n)` | Tidak | Gabungkan dengan `.map` seperlunya untuk array berukuran kecil–menengah |
| Cari item pertama | `.find(...)` / `.findIndex(...)` | `O(n)` | Tidak | Berhenti segera begitu kondisi cocok, jauh lebih efisien dari `.filter()[0]` |
| Cek kondisi cepat | `.some(...)` / `.every(...)` | `O(n)` | Tidak | Melakukan short-circuit seketika saat jawaban sudah pasti |
| Urut tanpa mutasi | `.toSorted((a, b) => a - b)` | `O(n log n)` | Tidak | Selalu sertakan comparator numerik untuk array angka |
| Ubah 1 elemen salinan | `.with(index, nilaiBaru)` | `O(n)` | Tidak | Mengembalikan array baru dengan satu indeks diperbarui secara bersih |

### Tuple untuk data posisi berkolom tetap

[Tuple](../../../05-lampiran/glosarium.md#tuple) di TypeScript adalah tipe array dengan panjang dan tipe tiap posisi yang ditetapkan secara ketat. Sejak TypeScript modern, Anda dapat memberi **label** pada tiap elemen agar IDE menampilkan nama deskriptif tanpa memengaruhi runtime sama sekali:

```typescript
type SlotLayananTuple = readonly [
  kodeLayanan: string,
  tarifSen: number,
  durasiMenit: number,
];

const slotUtama: SlotLayananTuple = ['CREAMBATH-VIP', 275_000_00, 90];
const [kodeSlot, tarifSlotSen, durasiMenit] = slotUtama;
```

Tuple juga mendukung elemen opsional (`[string, number?]`) maupun elemen rest (`[string, ...number[]]`), misalnya saat memodelkan return dua nilai `[ok, hasil]` atau baris ringkas sebelum dipetakan ke DTO. Meski demikian, bila sebuah tuple melewati lebih dari 3–4 elemen atau melintasi batas controller API publik, gantilah dengan `interface` bernama field eksplisit supaya JSON response memiliki property key yang jelas dan mudah dievolusi.

### Object sebagai dictionary vs Map, Set, dan WeakMap

Menggunakan object polos `{}` (`Record<string, number>`) untuk menyimpan data yang key-nya berasal dari input pengguna, header HTTP, atau database dinamis memiliki empat kelemahan serius dibanding `Map`:

1. **Pencemaran prototype (`in` / prototype properties)**: setiap object biasa mewarisi `Object.prototype` yang berisi `toString`, `constructor`, `valueOf`, hingga `__proto__`. Cek `"toString" in dictBiasa` mengembalikan `true` meskipun katalog Anda belum pernah mendaftarkan `"toString"`! Dalam kasus paling berbahaya, penulisan tidak terfilter ke `obj[kunciPengguna][prop] = val` membuka celah **prototype pollution** yang dapat mengubah perilaku seluruh object aplikasi. Kalau terpaksa memakai object untuk JSON map, wajib cek keanggotaan memakai `Object.hasOwn(dict, key)` atau buat dictionary tanpa prototype lewat `Object.create(null)`.
2. **Pembatasan tipe key**: key pada object JavaScript selalu dipaksa menjadi `string` atau `symbol` — angka `101` diubah menjadi `"101"`, dan object `{ id: 1 }` berubah menjadi `"[object Object]"` sehingga seluruh object bertabrakan pada slot tunggal yang sama! Sebaliknya, `Map` menerima key bertipe apa pun termasuk number, tuple, maupun referensi object unik.
3. **Menghitung ukuran dan iterasi**: membaca panjang `Map` cukup memanggil `.size` (`O(1)`), sedangkan object polos harus memanggil `Object.keys(obj).length` (`O(n)` mengalokasikan array key sementara).
4. **Performa tambah-hapus dinamis**: `Map` dirancang untuk churn tambah/hapus (`set`/`delete`) berkali-kali secara aman tanpa mengalami deoptimasi hidden class (Shapes) di V8 seperti yang terjadi ketika melakukan `delete obj[k]`.

Selain `Map`, JavaScript menyediakan dua saudara dekat yang sangat krusial di backend:

- **`Set<T>`**: menyimpan himpunan nilai unik dengan pengecekan `.has(x)` rata-rata `O(1)` menggunakan algoritma perbandingan `SameValueZero` (`NaN` dianggap sama dengan `NaN`, dan `+0` sama dengan `-0`). Sangat berguna untuk mendeduplikasi daftar kode layanan yang dikirim client, memeriksa izin akses role pengguna dalam konstanta waktu, maupun mencari irisan antar cabang seperti antara **salon-melati-rekaan** dan **studio-senja-rekaan**. Berbeda dengan `Array.includes` yang memindai seluruh daftar dari depan sampai belakang, `set.has()` tetap stabil meskipun katalog berkembang sepuluh kali lipat.
- **`WeakMap<K extends object, V>` (serta `WeakSet<T extends object>`)**: menyimpan metadata atau penanda status per instance object tanpa mencegah garbage collector membersihkan object key tersebut ketika sudah tidak dipakai lagi di alur request. Contoh nyatanya adalah cache hasil komputasi, status validasi token per request context, atau flag prioritas VIP yang terikat ke instance `EntriBooking` tertentu: begitu siklus request HTTP berakhir dan object `EntriBooking` lepas dari scope, entri `WeakMap` otomatis lenyap di GC berikutnya tanpa perlu menulis kode bersih-bersih `.delete()` manual sehingga aman dari memory leak pada server yang berjalan berbulan-bulan.

Sebagai pelengkap intuisi struktur data di TypeScript, tabel di bawah membandingkan karakteristik utama `Object` polos, `Map`, `Set`, `WeakMap`, serta `Record` supaya keputusan desain dapat diambil tanpa menebak-nebak:

| Struktur data | Tipe key yang diizinkan | Jaminan urutan iterasi | Keanggotaan `.size` / panjang | Aman dari prototype key | Skenario tepat di NestJS |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `{}` (`Object` biasa) | `string` & `symbol` saja | Urutan khusus integer lalu string | Harus via `Object.keys(o).length` `O(n)` | Tidak (kecuali `Object.create(null)`) | DTO JSON statis dengan key tetap |
| `Map<K, V>` | Tipe apa saja (primitif maupun object) | Urutan sisip ketat (`insertion order`) | Properti `.size` `O(1)` | Ya sepenuhnya | Indeks pencarian dinamis, hitungan frekuensi, kamus tenant |
| `Set<T>` | Nilai unik tipe apa saja | Urutan sisip ketat | Properti `.size` `O(1)` | Ya sepenuhnya | Deduplikasi SKU/tag, allowlist izin, operasi himpunan |
| `WeakMap<K, V>` | Hanya `object` / `symbol` tidak terdaftar | Tidak dapat diiterasi | Tidak ada | Ya sepenuhnya | Cache metadata per objek terikat garbage collector |
| `Record<UnionK, V>` | Key union tertutup saat compile time | Sama seperti object JSON biasa | Statis / `Object.keys` | Aman jika union tertutup literal | Kamus label enum, tabel konfigurasi tarif tetap |

> [!WARNING]
> **Jebakan:** Karena key pada `WeakMap` dapat dikumpulkan oleh garbage collector kapan saja, `WeakMap` **tidak dapat** diiterasi (tidak memiliki `.keys()`, `forEach`, maupun `.size`) dan hanya menerima object atau registered `symbol` sebagai key — memasukkan string atau angka akan langsung melempar `TypeError`. Selain itu, jika Anda melakukan `JSON.stringify(map)` secara langsung, JavaScript memperlakukan instance `Map` maupun `Set` sebagai object kosong `{}`! Selalu konversikan dulu dengan `Object.fromEntries(map)` atau `[...set]` sebelum serialisasi JSON response NestJS.

### Record, readonly array, as const, dan batas compile-time TypeScript

Untuk kamus dengan **kumpulan key yang sudah tertutup di waktu kompilasi** — seperti label status booking dari union `type StatusBooking = 'MENUNGGU' | 'TERKONFIRMASI' | 'BATAL'` — TypeScript menyediakan utility type `Record<K, V>`:

- **`Readonly<Record<StatusBooking, string>>`**: memaksa compiler memeriksa secara menyeluruh (exhaustive) bahwa seluruh kemungkinan status memiliki label teks. Jika esok hari Anda menambah status baru `'SELESAI'` ke union `StatusBooking`, compiler TypeScript langsung menandai file mapping yang lupa ditangani dengan error build.
- **`Partial<Record<StatusBooking, number>>`**: dipakai ketika hasil agregasi mungkin belum memuat semua varian status (misalnya hari ini tidak ada booking berstatus `'BATAL'`). Compiler memaksa pemanggil menangani hasil `undefined` saat membaca properti status.

Berbeda dari `List.of()` di Java atau `FrozenDictionary` di .NET yang memblokir mutasi pada level **runtime** JVM/CLR, pembatas seperti `readonly T[]`, `ReadonlyArray<T>`, `ReadonlyMap<K, V>`, `ReadonlySet<T>`, dan `as const` di TypeScript bersifat **compile-time erasure**. Ketika dijalankan di Node.js 26 menggunakan native type stripping (atau di-compile ke `dist/*.js`), seluruh kata kunci `readonly` dan `as const` terhapus dari kode JavaScript!

Untuk memaksakan pembekuan sungguhan di runtime ketika Anda benar-benar perlu memblokir mutasi kode JavaScript pihak ketiga (atau mengetes pelanggaran mutasi dengan unit test), Anda harus memanggil `Object.freeze(...)`. Namun berhati-hatilah: `Object.freeze` hanya bekerja **1 level (shallow)** — properti objek atau array bersarang di dalamnya tetap bisa dimodifikasi kecuali dibekukan ulang secara rekursif atau dilindungi desain immutable.

> [!IMPORTANT]
> **Di production:** Gunakan `Record<StatusEnum, T> satisfies ...` bersama `as const` untuk tabel lookup konstan agar TypeScript menjaga kelengkapan key statis di CI sekaligus memberi autocomplete literal yang presisi; pakai `Map` atau `Set` setiap kali key berasal dari ID pengguna, kode layanan dari database, atau input request HTTP eksternal.

> [!NOTE]
> **Yang baru di versi berikutnya:** Sejak spesifikasi ES2025 yang sudah didukung oleh runtime Node.js 26, `Set.prototype` dilengkapi method himpunan bawaan seperti `.intersection()`, `.union()`, `.difference()`, dan `.isSubsetOf()`. Namun karena banyak proyek TypeScript masih menyetel `"target": "es2024"` di `tsconfig.json` selama masa transisi ecosystem, proyek Anda baru melihat tipe deklarasi bawaan method tersebut setelah menaikkan `"lib"` / `"target"` ke `"es2025"` atau `"esnext"` — sebelum itu, menulis helper eksplisit di atas `Set` tetap portabel dan terjamin lulus `tsc --noEmit` ketat.

---

## Praktik

Sekarang kita buat proyek TypeScript 7 di direktori `kode/` yang menggunakan mode kompilasi paling ketat dan kompatibel langsung dengan native type stripping Node.js 26 (`erasableSyntaxOnly` serta `verbatimModuleSyntax`). Seluruh contoh memproses katalog, tuple tarif sen (integer minor unit Rupiah agar bebas error floating-point biner), `Map`, `Set`, `WeakMap`, `Record`, dan komparasi Big-O untuk **salon-melati-rekaan** serta **studio-senja-rekaan**.

Pertama, konfigurasi proyek ada di file `kode/package.json` dan `kode/tsconfig.json`.

File `kode/package.json`:

```json
{
  "name": "belajar-modul-05-collections",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-koleksi.ts",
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

Berikut implementasi modul inti `src/koleksi-booking.ts`. Perhatikan bahwa semua tarif layanan dan subtotal disimpan dalam satuan sen bilangan bulat (`tarifSen`) lalu di-format dengan `Intl.NumberFormat('id-ID')` di lapisan tampilan saja:

```typescript
// File: src/koleksi-booking.ts
export type StatusBooking = 'MENUNGGU' | 'TERKONFIRMASI' | 'BATAL';

// Tuple berlabel readonly: [kodeLayanan, tarifSen, durasiMenit]
export type SlotLayananTuple = readonly [
  kodeLayanan: string,
  tarifSen: number,
  durasiMenit: number,
];

export interface EntriBooking {
  readonly id: string;
  readonly tenant: string;
  readonly kodeLayanan: string;
  readonly status: StatusBooking;
}

export const LABEL_STATUS: Readonly<Record<StatusBooking, string>> = {
  MENUNGGU: 'Menunggu konfirmasi',
  TERKONFIRMASI: 'Sudah terjadwal',
  BATAL: 'Dibatalkan',
} as const;

export const JAM_BUKA_STANDAR = ['09:00', '11:00', '14:00', '16:00'] as const;

const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  const rupiah = Math.round(nilaiSen / 100);
  return `Rp ${rupiahFormatter.format(rupiah)}`;
}

// 1. Non-mutating toSorted() mencegah mutasi array asli dan jebakan urut leksikografis
export function urutkanTarifTanpaMutasi(
  tarifList: readonly number[],
): readonly number[] {
  return tarifList.toSorted((a, b) => a - b);
}

// 2. Object literal vs Map untuk key dinamis pengguna
export function ujiJebakanObjectVsMap(
  entri: readonly (readonly [string, number])[],
  kunciBerbahaya: string,
): {
  readonly objectLiteralKenaProto: boolean;
  readonly mapAmanKetemu: boolean;
  readonly mapUkuran: number;
} {
  const dictObjek: Record<string, number> = {};
  const mapAman = new Map<string, number>();

  for (const [k, v] of entri) {
    dictObjek[k] = v;
    mapAman.set(k, v);
  }

  return {
    objectLiteralKenaProto: kunciBerbahaya in dictObjek,
    mapAmanKetemu: mapAman.has(kunciBerbahaya),
    mapUkuran: mapAman.size,
  };
}

// 3. Set untuk deduplikasi dan irisan layanan antar cabang
export function analisisSetLayanan(
  layananMelati: readonly string[],
  layananSenja: readonly string[],
): {
  readonly unikMelati: readonly string[];
  readonly tersediaDiKeduanya: readonly string[];
} {
  const setMelati = new Set(layananMelati);
  const setSenja = new Set(layananSenja);

  const irisan: string[] = [];
  for (const kode of setMelati) {
    if (setSenja.has(kode)) {
      irisan.push(kode);
    }
  }

  return {
    unikMelati: [...setMelati].toSorted(),
    tersediaDiKeduanya: irisan.toSorted(),
  };
}

// 4. WeakMap: metadata sesi terikat siklus hidup objek (GC-friendly)
const metaRequestMap = new WeakMap<EntriBooking, { readonly prioritasVip: boolean }>();

export function tandaiPrioritasBooking(
  booking: EntriBooking,
  prioritasVip: boolean,
): void {
  metaRequestMap.set(booking, { prioritasVip });
}

export function cekPrioritasBooking(booking: EntriBooking): boolean {
  return metaRequestMap.get(booking)?.prioritasVip ?? false;
}

// 5. Partial<Record<StatusBooking, number>> untuk ringkasan status
export function hitungRingkasanStatus(
  daftar: readonly EntriBooking[],
): Partial<Record<StatusBooking, number>> {
  const rekap: Partial<Record<StatusBooking, number>> = {};
  for (const item of daftar) {
    rekap[item.status] = (rekap[item.status] ?? 0) + 1;
  }
  return rekap;
}

// 6. Perbandingan langkah Big-O: O(n^2) nested find vs O(n) Map lookup
export function bandingkanBigOBooking(
  katalog: readonly SlotLayananTuple[],
  antreanKode: readonly string[],
): {
  readonly langkahNestedLoop: number;
  readonly langkahMapIndex: number;
  readonly totalSen: number;
} {
  let langkahNested = 0;
  for (const kodeCari of antreanKode) {
    for (const [kode] of katalog) {
      langkahNested++;
      if (kode === kodeCari) break;
    }
  }

  const indeksKatalog = new Map<string, number>();
  let langkahMap = 0;
  for (const [kode, tarifSen] of katalog) {
    indeksKatalog.set(kode, tarifSen);
  }

  let totalSen = 0;
  for (const kodeCari of antreanKode) {
    langkahMap++;
    totalSen += indeksKatalog.get(kodeCari) ?? 0;
  }

  return {
    langkahNestedLoop: langkahNested,
    langkahMapIndex: langkahMap,
    totalSen,
  };
}
```

Sekarang kita buat program CLI eksekusi langsungnya di `src/cli-koleksi.ts` beserta unit test Node native test runner di `test/koleksi-booking.test.ts`:

```typescript
// File: src/cli-koleksi.ts
import {
  analisisSetLayanan,
  bandingkanBigOBooking,
  cekPrioritasBooking,
  formatRupiahDariSen,
  hitungRingkasanStatus,
  JAM_BUKA_STANDAR,
  LABEL_STATUS,
  tandaiPrioritasBooking,
  ujiJebakanObjectVsMap,
  urutkanTarifTanpaMutasi,
  type EntriBooking,
  type SlotLayananTuple,
} from './koleksi-booking.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Collections TS ===');

// 1. Array non-mutating toSorted()
const tarifMentah = [350_000_00, 120_000_00, 90_000_00];
const tarifTerurut = urutkanTarifTanpaMutasi(tarifMentah);
console.log(
  `Tarif asli awal=${formatRupiahDariSen(tarifMentah[0])}, terurut[0]=${formatRupiahDariSen(tarifTerurut[0])}`,
);

// 2. Tuple layanan & jam buka as const
const slotUtama: SlotLayananTuple = ['CREAMBATH-VIP', 275_000_00, 90];
const [kodeSlot, tarifSlotSen, durasiMenit] = slotUtama;
console.log(
  `Tuple slot=${kodeSlot} (${durasiMenit} mnt, ${formatRupiahDariSen(tarifSlotSen)}) | Jam buka[0]=${JAM_BUKA_STANDAR[0]}`,
);

// 3. Prototype trap pada Object vs Map
const hasilProto = ujiJebakanObjectVsMap(
  [
    ['CREAMBATH-VIP', 275_000_00],
    ['POTONG-REKA', 110_000_00],
  ],
  'toString',
);
console.log(
  `Key 'toString': Object kena proto=${hasilProto.objectLiteralKenaProto} | Map.has=${hasilProto.mapAmanKetemu}, size=${hasilProto.mapUkuran}`,
);

// 4. Set dedup & irisan cabang
const hasilSet = analisisSetLayanan(
  ['POTONG-REKA', 'CREAMBATH-VIP', 'POTONG-REKA', 'FACIAL-GLOW'],
  ['STUDIO-REKAM', 'CREAMBATH-VIP', 'MIXING-AUDIO'],
);
console.log(
  `Set Melati (${hasilSet.unikMelati.length}): ${hasilSet.unikMelati.join(', ')} | Irisan=${hasilSet.tersediaDiKeduanya.join(', ')}`,
);

// 5. WeakMap + Record status summary
const daftarBooking: readonly EntriBooking[] = [
  { id: 'BK-01', tenant: 'salon-melati-rekaan', kodeLayanan: 'CREAMBATH-VIP', status: 'TERKONFIRMASI' },
  { id: 'BK-02', tenant: 'studio-senja-rekaan', kodeLayanan: 'STUDIO-REKAM', status: 'MENUNGGU' },
  { id: 'BK-03', tenant: 'salon-melati-rekaan', kodeLayanan: 'FACIAL-GLOW', status: 'TERKONFIRMASI' },
];
tandaiPrioritasBooking(daftarBooking[0], true);
const ringkasan = hitungRingkasanStatus(daftarBooking);
console.log(
  `WeakMap VIP BK-01=${cekPrioritasBooking(daftarBooking[0])} | ${LABEL_STATUS.TERKONFIRMASI}=${ringkasan.TERKONFIRMASI ?? 0}, ${LABEL_STATUS.MENUNGGU}=${ringkasan.MENUNGGU ?? 0}`,
);

// 6. Big-O: 200 layanan katalog, 200 lookup di akhir array
const katalogBesar: SlotLayananTuple[] = Array.from({ length: 200 }, (_, i) => [
  `LAY-${String(i + 1).padStart(3, '0')}`,
  100_000_00,
  60,
]);
const antreanAkhir = Array.from({ length: 50 }, () => 'LAY-200');
const hasilBigO = bandingkanBigOBooking(katalogBesar, antreanAkhir);
console.log(
  `Big-O (200 katalog x 50 lookup akhir): Nested O(n*m)=${hasilBigO.langkahNestedLoop} vs Map O(m)=${hasilBigO.langkahMapIndex} (${formatRupiahDariSen(hasilBigO.totalSen)})`,
);
```

```typescript
// File: test/koleksi-booking.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analisisSetLayanan,
  bandingkanBigOBooking,
  cekPrioritasBooking,
  hitungRingkasanStatus,
  tandaiPrioritasBooking,
  ujiJebakanObjectVsMap,
  urutkanTarifTanpaMutasi,
  type EntriBooking,
  type SlotLayananTuple,
} from '../src/koleksi-booking.ts';

describe('koleksi-booking Modul 05', () => {
  it('urutkanTarifTanpaMutasi tidak mengubah array asal dan mengurutkan numerik', () => {
    const asal = [350_000_00, 90_000_00, 120_000_00];
    const urut = urutkanTarifTanpaMutasi(asal);
    assert.deepEqual(asal, [350_000_00, 90_000_00, 120_000_00]);
    assert.deepEqual(urut, [90_000_00, 120_000_00, 350_000_00]);
  });

  it('ujiJebakanObjectVsMap membuktikan prototype trap pada {} dan keamanan Map', () => {
    const res = ujiJebakanObjectVsMap([['A', 1]], 'toString');
    assert.equal(res.objectLiteralKenaProto, true);
    assert.equal(res.mapAmanKetemu, false);
    assert.equal(res.mapUkuran, 1);
  });

  it('analisisSetLayanan mendeduplikasi dan menghitung irisan antar tenant', () => {
    const res = analisisSetLayanan(['A', 'B', 'A'], ['B', 'C']);
    assert.deepEqual(res.unikMelati, ['A', 'B']);
    assert.deepEqual(res.tersediaDiKeduanya, ['B']);
  });

  it('WeakMap dan Record status bekerja akurat', () => {
    const entri: EntriBooking = {
      id: 'BK-99',
      tenant: 'salon-melati-rekaan',
      kodeLayanan: 'POTONG-REKA',
      status: 'TERKONFIRMASI',
    };
    tandaiPrioritasBooking(entri, true);
    assert.equal(cekPrioritasBooking(entri), true);
    const rekap = hitungRingkasanStatus([entri]);
    assert.equal(rekap.TERKONFIRMASI, 1);
  });

  it('bandingkanBigOBooking jauh lebih hemat langkah dengan Map', () => {
    const katalog: SlotLayananTuple[] = Array.from({ length: 100 }, (_, i) => [
      `L-${i + 1}`,
      50_000_00,
      30,
    ]);
    const res = bandingkanBigOBooking(katalog, ['L-100', 'L-100']);
    assert.equal(res.langkahNestedLoop, 200);
    assert.equal(res.langkahMapIndex, 2);
    assert.equal(res.totalSen, 100_000_00);
  });
});
```

Saat menjalankan `node .\kode\src\cli-koleksi.ts` (atau memeriksa keseluruhan suite melalui `pwsh -NoProfile -File .\kode\uji.ps1`), output konsol persis yang tercetak adalah:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Collections TS ===
Tarif asli awal=Rp 350.000, terurut[0]=Rp 90.000
Tuple slot=CREAMBATH-VIP (90 mnt, Rp 275.000) | Jam buka[0]=09:00
Key 'toString': Object kena proto=true | Map.has=false, size=2
Set Melati (3): CREAMBATH-VIP, FACIAL-GLOW, POTONG-REKA | Irisan=CREAMBATH-VIP
WeakMap VIP BK-01=true | Sudah terjadwal=2, Menunggu konfirmasi=1
Big-O (200 katalog x 50 lookup akhir): Nested O(n*m)=10000 vs Map O(m)=50 (Rp 5.000.000)
```

Tampak langsung dari output tersebut betapa jauhnya selisih kerja antara dua pendekatan pencarian di atas: mencocokkan 50 antrean terhadap target terakhir dari katalog 200 layanan membutuhkan 10.000 langkah pembandingan pada nested loop `O(n * m)`, sedangkan membangun indeks `Map` sekali saja lalu menanyakannya lewat `.get()` memangkas total operasi menjadi tepat 50 langkah `O(m)` ditambah waktu konstruksi `Map` awal sebesar 200 langkah. Hal penting lain yang terlihat jelas pada baris ketiga adalah bukti mengapa key input pengguna yang bernilai `'toString'` mengecoh operator `in` pada object biasa (`true`), namun tidak ada sama sekali di dalam `Map` bersih (`false`).

### Mengurai cara kerja kompleksitas Big-O di runtime Node.js single-threaded

Konsep [Big-O notation](../../../05-lampiran/glosarium.md#big-o) di Node.js memiliki bobot dampak yang sedikit berbeda dibanding backend multi-thread default seperti ASP.NET Core maupun Spring Boot. Ketika satu endpoint Spring Boot tersandung algoritma kuadratik `O(n^2)` memproses 10.000 entri, hanya satu worker thread yang terbebani selama beberapa ratus milidetik sementara puluhan thread request lain tetap berjalan paralel di core CPU lain. Sebaliknya, pada Node.js yang melayani seluruh traffic HTTP masuk di atas satu event loop JavaScript tunggal, loop sinkron kuadratik sepanjang 500 milidetik otomatis membekukan respons seluruh pengguna aplikasi lain — termasuk health check liveness probe Kubernetes yang tidak sempat menjawab tepat waktu sehingga pod berisiko di-restart oleh orchestrator!

Dengan menjaga setiap penggabungan dua array di service NestJS pada kompleksitas linear `O(n + m)` menggunakan `Map` atau `Set` (alokasi sekali sebelum loop utama), ukuran input yang melonjak 10x lipat dari 500 menjadi 5.000 item hanya menambah waktu pemrosesan sekitar beberapa ratus mikrodetik dan tidak pernah memblokir event loop secara membahayakan.

---

## Konvensi & best practice production

1. **Gunakan method array non-mutating (`toSorted`, `toReversed`, `toSpliced`, `with`) atau spread `[...arr]` untuk mengolah state di service NestJS.** Memutasi array parameter langsung menciptakan bug efek samping ketika array sumber berasal dari cache atau konfigurasi bersama.
2. **Selalu tulis comparator eksplisit `(a, b) => a - b` pada `.sort()` dan `.toSorted()` untuk tipe angka.** Mengandalkan sorting default tanpa comparator mengubah semua angka menjadi string sementara dan mengurutkan `100` lebih awal dari `20`.
3. **Pakai `Map` dan `Set` untuk key dinamis; batasi `Record<K, V>` hanya untuk key tertutup union atau literal.** Apabila JSON request harus diolah sebagai kamus bertipe object, hindari pengecekan dengan operator `in` dan pastikan validasi key melalui schema (seperti Zod di modul validasi nanti) membuang key `__proto__` maupun `constructor`.
4. **Berikan tipe `readonly T[]` pada parameter fungsi dan return type interface.** Menandai parameter sebagai `readonly` mencegah developer lain secara tidak sengaja memanggil `.push()` atau `.splice()` di dalam fungsi pembantu yang semestinya bersifat murni ([pure function](../../../05-lampiran/glosarium.md#pure-function)).
5. **Konversikan `Map` atau `Set` secara eksplisit sebelum serialisasi HTTP JSON di controller NestJS.** `JSON.stringify(new Map([['a', 1]]))` mengembalikan `"{}"`; gunakan `Object.fromEntries(map)` (setelah memastikan tidak ada key berbahaya) atau `[...map.entries()]` / `[...set]` untuk menghasilkan array JSON yang konsisten.
6. **Gunakan `WeakMap` untuk memoization maupun metadata berbasis lifecycle request atau DOM/instance object.** Dengan begitu seluruh catatan tambahan otomatis bersih di fase garbage collection begitu objek utamanya selesai diproses tanpa perlu timer manual.

---

## Kesalahan umum (anti-pattern)

1. **Memanggil `.sort()` pada array angka tanpa comparator serta langsung pada array input.** Selain memutasi array pemanggil di tempat, hasilnya keliru secara numerik (`[350000, 120000, 90000].sort()` menjadi `[120000, 350000, 90000]`).

```typescript
// Pseudo-code (salah — mengurutkan secara leksikografis DAN memutasi array asal)
function ambilTarifTerendah(tarifSen: number[]): number {
  tarifSen.sort();
  return tarifSen[0];
}
```

2. **Menggunakan `in` atau `dict[keyInput]` pada object polos `{}` untuk lookup input pengguna.** Memasukkan key `"constructor"` atau `"toString"` langsung dianggap valid karena terwarisi dari `Object.prototype` sehingga melewati validasi keberadaan data dan mengacaukan penghitungan subtotal.

```typescript
// Pseudo-code (salah — "constructor" in katalog mengembalikan true!)
const katalog: Record<string, number> = { CREAMBATH: 200_000_00 };
if (kodeDariUser in katalog) {
  // Jika kodeDariUser === "toString", nilainya berupa function, bukan number!
  total += katalog[kodeDariUser];
}
```

3. **Mengira `readonly` dan `as const` memblokir mutasi kode JavaScript eksternal di runtime.** Setelah `tsc` atau type stripping Node.js 26 membuang tipe, `const arr = ['A', 'B'] as const` hanyalah array biasa di V8 kecuali dibekukan dengan `Object.freeze` atau tidak pernah terekspos keluar modul.
4. **Mengembalikan `Object.freeze(nestedObj)` dan menyangka seluruh properti bersarang di dalamnya ikut beku.** Seperti terverifikasi di Latihan 3, `Object.freeze` hanya membekukan satu level terluar; properti array atau object bertingkat di dalamnya tetap bisa di-`.push()` tanpa error TypeError maupun warning runtime.
5. **Pencocokan silang `O(n * m)` memakai `array.find` di dalam `.map` atau `for...of` untuk ribuan record booking.** Ketika request impor menggabungkan 2.000 baris booking terhadap 1.000 daftar layanan, 2 juta iterasi pemblokir event loop Node.js langsung membekukan thread tunggal utama sehingga request pengguna lain ikut timeout. Bangun `new Map(katalog.map(x => [x.kode, x]))` sekali di depan loop (`O(n + m)`).

---

## Di dunia nyata

Pada backend NestJS untuk **salon-melati-rekaan** dan **studio-senja-rekaan**, layanan kalkulator tagihan slot menerima daftar booking masuk untuk satu hari penuh sekaligus. Daripada melakukan `await` atau pemindaian `katalog.find(...)` di dalam loop di atas thread event loop tunggal Node.js — di mana beban CPU sinkron `O(n^2)` langsung menghentikan semua request lain pada instance container yang sama — service membangun `Map<string, SlotLayananTuple>` dari katalog layanan terlebih dahulu dalam waktu `O(n)`, lalu menghitung seluruh tagihan ratusan slot dalam `O(m)` sub-milidetik.

Daftar kategori tag layanan dinormalisasi dan dideduplikasi memakai `Set<string>` sebelum disimpan ke JSONB maupun dibandingkan lintas tenant. Sementara itu, ketika request webhook atau middleware perlu menempelkan flag evaluasi prioritas VIP atau konteks tracing internal pada entri booking selama siklus pemrosesan request tanpa mengubah bentuk DTO yang diserialisasi keluar, developer menyimpannya di dalam `WeakMap<EntriBooking, Metadata>` sehingga serializer NestJS tetap bersih dan tidak pernah menahan referensi memory usang setelah response selesai dikirim ke client.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk domain **salon-melati-rekaan** dan **studio-senja-rekaan**, kemudian verifikasi tipe TypeScript 7 (`tsc --noEmit` ketat) dan unit test `node --test` memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

### Latihan 1 · Non-mutating sorting dan agregasi Tuple layanan

Buat modul `solusi/latihan-1/ringkas-antrean.ts` beserta unit test `ringkas-antrean.test.ts` yang menerima `readonly SlotTuple[]` (`[kode: string, tarifSen: number]`), mengurutkannya menaik berdasarkan `tarifSen` memakai `.toSorted(...)` tanpa memutasi input asal, serta menghitung `totalSen` dengan `.reduce(...)`.

- *Kriteria selesai:* Lulus `tsc --noEmit` dan `node --test`; input array asal terbukti tidak berubah urutannya saat input memiliki `['CREAMBATH', 200_000_00]` diikuti `['POTONG', 85_000_00]`.

### Latihan 2 · Keamanan key prototype dengan Map dan cache WeakMap

Buat modul `solusi/latihan-2/src/peta-layanan.ts` beserta unit testnya untuk membangun `Map<string, number>` dari pasangan tuple dan mengelola metadata tag terdeduplikasi (`[...new Set(tags)].toSorted()`) pada object `SesiKlien` menggunakan `WeakMap`.

- *Kriteria selesai:* `map.has('constructor')` bernilai `false`, `map.get('MIXING')` mengembalikan tarif sen akurat, serta `ambilTagSesi` mengembalikan tag unik terurut `['studio', 'vip']`.

### Latihan 3 · Record exhaustive, as const, dan batas Object.freeze shallow

Buat modul `solusi/latihan-3/src/konfigurasi-beku.ts` menggunakan `as const satisfies Record<PaketStudio, number>` untuk `'DASAR' | 'REKAMAN' | 'MASTERING'`, serta fungsi `buatKonfigShallow()` yang membuktikan di unit test bahwa `Object.freeze` melempar `TypeError` pada mutasi top-level namun array bersarang di dalamnya masih bisa di-`.push()`.

- *Kriteria selesai:* Kedua test pada `test/konfigurasi-beku.test.ts` lulus saat `uji.ps1` dijalankan.

### Latihan 4 · Perbandingan CLI Big-O Array.find vs Map.get

Buat modul CLI `solusi/latihan-4/src/benchmark-koleksi.ts` (aman diimpor oleh test tanpa langsung memanggil `process.exit`) yang mengukur jumlah langkah pencarian key terakhir di dalam `N` elemen antara `Array.find` linear vs `Map.get`. Jika argumen CLI tidak valid atau `<= 0`, keluar dengan kode `2`.

- *Kriteria selesai:* Memanggil `node .\solusi\latihan-4\src\benchmark-koleksi.ts 400` mencetak `N=400 -> Array.find=400 vs Map.get=1`, dan argumen `0` mengembalikan exit code `2`.

---

## Ringkasan

- Gunakan method non-mutating **`.toSorted()`, `.toReversed()`, `.with()`** dan selalu tulis comparator numerik `(a, b) => a - b` agar array input tidak bermutasi maupun terurut secara string leksikografis.
- Manfaatkan **labeled readonly tuple** untuk pasangan nilai tetap berukuran kecil, dan **`interface`** ketika struktur data melewati batas modul atau menjadi payload API publik.
- Pilih **`Map` dan `Set`** untuk kamus berkunci dinamis atau deduplikasi himpunan supaya bebas jebakan properti prototype object polos; pakai **`WeakMap`** untuk metadata per object yang tidak membebani garbage collector.
- Terapkan **`Record<UnionKey, V>`** plus **`readonly` / `as const`** untuk menjaga kelengkapan mapping konstan di compile time, sambil mengingat bahwa penegakan runtime di Node.js memerlukan `Object.freeze` atau enkapsulasi eksplisit.
- Hindari pemindaian berulang **`O(n^2)`** di atas event loop tunggal Node.js dengan mengindeks koleksi pencarian ke dalam `Map` atau `Set` terlebih dahulu.

---

## Referensi resmi

- [Array — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)
- [Map — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map)
- [Set — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set)
- [WeakMap — JavaScript Reference (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap)
- [TypeScript Handbook — Object Types, Tuple, and Utility Types](https://www.typescriptlang.org/docs/handbook/2/objects.html)

---

← [04 · Method & function](../04-method-dan-function/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [06 · String, tanggal-waktu, angka & uang](../06-string-tanggal-waktu-angka-dan-uang/README.md) →
