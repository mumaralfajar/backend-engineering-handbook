# Modul 48 — Integrasi & Modernisasi Legacy di NestJS

> **Track:** NestJS (TypeScript) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md)

Di banyak startup SaaS Indonesia, fitur baru jarang dibangun dari nol. Pada **AntreRapi (PT Antre Rapi Nusantara)**, prototipe awal berupa layanan Express/JavaScript masih melayani widget booking lama di situs web dan link bio Instagram milik UMKM pelanggan. Menggantinya sekaligus (big-bang rewrite) berisiko menghentikan transaksi pelanggan di production.

Modul ini membahas migrasi bertahap dari Express/JavaScript ke NestJS/TypeScript dengan pola [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig). Anda akan membungkus kontrak lama memakai [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) dua arah, mengatur perpindahan trafik per tenant dengan [feature flag](../../../05-lampiran/glosarium.md#feature-flag) dan global kill switch, memvalidasi kesetaraan respons lewat shadow mode dan [contract test](../../../05-lampiran/glosarium.md#contract-test), serta melindungi panggilan ke sistem lama dan vendor tidak andal dengan [timeout](../../../05-lampiran/glosarium.md#timeout), [retry](../../../05-lampiran/glosarium.md#retry) selektif ber-[backoff](../../../05-lampiran/glosarium.md#backoff), dan [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan risiko big-bang rewrite, parallel run, dan [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig), lalu merancang routing per tenant dengan global kill switch untuk `/api/legacy/*`.
2. Mengimplementasikan [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) dua arah di NestJS yang menerjemahkan payload `snake_case`, nominal rupiah string, waktu lokal WIB (`+07:00`), dan kode status numerik ke model domain [UTC](../../../05-lampiran/glosarium.md#utc).
3. Mengidentifikasi keterbatasan validasi runtime, parsing nominal, dan konversi zona waktu pada ACL minimal, lalu merancang pengaman memakai Zod dan zona waktu tenant.
4. Merancang parity check dan [contract test](../../../05-lampiran/glosarium.md#contract-test) berkelanjutan untuk mendeteksi field yang hilang, nilai yang bergeser, maupun field ekstra selama shadow mode.
5. Menerapkan [timeout](../../../05-lampiran/glosarium.md#timeout) eksplisit, [retry](../../../05-lampiran/glosarium.md#retry) terbatas hanya pada operasi [idempotent](../../../05-lampiran/glosarium.md#idempotency), dan state machine [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker) (`CLOSED`, `OPEN`, `HALF_OPEN`).
6. Menguji bridge legacy, router Strangler Fig, parity check, dan circuit breaker menggunakan Vitest, Supertest, serta `node:test`.

## Konsep

### Masalah yang diselesaikan

Prototipe awal AntreRapi dibangun cepat dengan Express/JavaScript tanpa TypeScript `strict: true` dan dengan kontrak JSON yang menempel ke form lama: field `snake_case` (`kode_booking`, `slug_usaha`), nominal string `"Rp 85.000"`, timestamp lokal WIB `"DD/MM/YYYY HH:mm"`, dan kode status numerik (`0`, `1`, `9`). Saat bisnis berkembang menjadi SaaS multi-tenant, fondasi ini menghambat rilis, menyulitkan penanganan zona waktu WIB/WITA/WIT, dan tidak memadai untuk isolasi tenant yang ketat.

Namun, widget booking yang terpasang di situs UMKM masih memanggil `/api/legacy/*`. Mengubah format JSON mendadak akan memutus booking pelanggan, sementara menulis ulang di branch terpisah selama berbulan-bulan menghentikan rilis fitur baru dan menumpuk risiko bug pada hari cutover. Selama transisi, NestJS juga tetap memanggil layanan lama dan vendor eksternal yang latensinya fluktuatif atau sesekali mengembalikan `502`/`503`/`504`.

Empat mekanisme modul ini menjawab masalah tersebut:

- **Strangler Fig** mengalihkan trafik per tenant bertahap dan dapat dibalik seketika.
- **Anti-Corruption Layer (ACL)** mengisolasi format lama agar tidak mencemari domain NestJS.
- **Shadow mode dan contract parity check** menjaga kompatibilitas kontrak sebelum dan sesudah cutover.
- **Timeout, retry selektif, dan circuit breaker** mencegah gangguan vendor menyeret seluruh aplikasi.

### Strategi migrasi bertahap: big-bang vs Strangler Fig

Sebelum membangun bridge, tim perlu memilih strategi migrasi sesuai toleransi risiko bisnis:

| Aspek | Big-bang rewrite | Parallel run penuh | Strangler Fig |
|---|---|---|---|
| Cara kerja | Bangun ulang 100% fitur lalu cutover sekaligus | Kedua sistem melayani semua trafik penuh | Router mencegat path lama dan memindahkan tenant bertahap |
| Risiko gangguan | Tinggi; berdampak ke semua tenant sekaligus | Sedang; tulis ganda rumit disinkronkan | Rendah; terbatas pada tenant pilot dan bisa di-rollback |
| Umpan balik production | Lambat; bug baru muncul saat rilis akhir | Cepat, tetapi biaya infra dua kali lipat | Cepat; tiap slice langsung teruji trafik nyata |
| Sinkronisasi data | Konversi satu kali saat downtime cutover | Tinggi; butuh rekonsiliasi kontinu | Terkendali; skema expand/contract bersama ACL |

Untuk SaaS seperti AntreRapi, **Strangler Fig** paling seimbang karena setiap tenant adalah unit isolasi alami. Tim dapat memindahkan satu endpoint untuk tenant pilot seperti `salon-melati`, memantau error rate dan parity mismatch, lalu memperluas ke tenant lain.

```mermaid
flowchart LR
    W["Widget Lama"] --> RT["Strangler Router (Flag Tenant)"]
    RT -->|"flag OFF atau kill switch"| EXP["Express/JS Legacy"]
    RT -->|"flag ON"| ACL["Anti-Corruption Layer"]
    ACL --> NEST["Domain NestJS"]
    NEST --> CB["Circuit Breaker Vendor"]
    CB --> VND["Vendor Eksternal"]
```

Widget lama tidak perlu tahu apakah request-nya ditangani Express atau NestJS. Path `/api/legacy/*` tetap sama, sementara router mengatur tujuan di belakang layar.

Kelemahan Strangler Fig adalah **utang transisi permanen**. Jika tim berhenti setelah memindahkan sebagian tenant atau lupa mencabut layanan lama, dua arsitektur akan berjalan berdampingan bertahun-tahun. Tetapkan kriteria sunset sejak awal: misalnya Express lama dimatikan setelah 100% tenant aktif berjalan di NestJS selama 30 hari penuh tanpa rollback.

### Feature flag per tenant, global kill switch, dan routing bertahap

**Feature flag** adalah sakelar runtime untuk menyalakan atau mematikan jalur kode tanpa deploy ulang. Di arsitektur Strangler Fig multi-tenant, flag per tenant dipasangkan dengan **global kill switch** yang langsung mengembalikan 100% trafik ke `express-legacy` saat insiden terjadi.

Pemisahan ini krusial secara operasional. Saat muncul lonjakan error `500` atau selisih nominal pada jam sibuk, operator on-call tidak boleh mematikan puluhan tenant satu per satu atau menunggu pipeline rollback selesai. Satu perubahan kill switch memotong jalur bermasalah dalam hitungan detik.

Pada `kode/antrerapi-legacy/src/legacy-acl.service.ts`:

```typescript
// File: src/legacy-acl.service.ts
  private readonly migratedTenants = new Set<string>(['salon-melati']);
  private globalKillSwitch = false;
  // ...
  setGlobalKillSwitch(enabled: boolean): void {
    this.globalKillSwitch = enabled;
  }

  routeTarget(tenantSlug: string): 'nestjs-acl' | 'express-legacy' {
    if (this.globalKillSwitch) return 'express-legacy';
    return this.migratedTenants.has(tenantSlug) ? 'nestjs-acl' : 'express-legacy';
  }
```

Pemeriksaan `this.globalKillSwitch` selalu berada paling atas agar kondisi darurat mengalahkan daftar `migratedTenants`.

Selain menentukan *kapan* trafik berpindah, tim juga perlu menentukan *di mana* router Strangler Fig dipasang. Ada dua opsi utama:

- **Di edge/API gateway atau reverse proxy (Nginx, Envoy, Cloud Load Balancer):** cocok bila Express lama dan NestJS berjalan di service terpisah dan tim menginginkan pemisahan kegagalan total. Jika proses NestJS crash atau mengalami memory leak, request tenant yang belum bermigrasi tetap mulus menuju Express tanpa melewati runtime Node.js NestJS. Kekurangannya, logika penentuan tenant dari body JSON atau header khusus memerlukan konfigurasi tambahan di gateway.
- **Di dalam aplikasi NestJS (`LegacyBridgeController`):** cocok untuk tahap awal migrasi atau modul kecil ketika kontrak legacy ingin langsung divalidasi dengan DTO, Zod, dan middleware logging yang sudah ada. Kelemahannya, NestJS menjadi titik lewatan (single hop) bagi seluruh trafik legacy sehingga ketersediaan NestJS memengaruhi tenant lama juga.

Pada proyek contoh offline, state flag disimpan di memori agar test cepat dan deterministik. Di production dengan banyak pod atau container Cloud Run, memori **tidak terbagi** antar-instance: mengubah flag lewat satu pod tidak memengaruhi pod lain. Simpan flag dan kill switch di penyimpanan terpusat seperti Redis, tabel database, atau layanan feature flag dengan cache lokal ber-TTL pendek (5–15 detik).

Urutan rollout tenant AntreRapi biasanya mengikuti empat ring:

1. **Ring 0 (internal):** tenant sandbox untuk smoke test pasca-deploy.
2. **Ring 1 (pilot):** tenant kooperatif seperti `salon-melati`.
3. **Ring 2 (gelombang):** ekspansi bertahap 10%, 25%, lalu 50% sambil memantau latensi p95 dan nol parity diff.
4. **Ring 3 (semua tenant):** 100% trafik ke NestJS ACL; Express lama masuk mode siaga sebelum dinonaktifkan.

Pastikan pula **kompatibilitas data untuk rollback**: data yang sempat ditulis NestJS harus tetap dapat dibaca Express lama selama masa transisi. Di praktik database, jalankan pola **expand/contract**: tambahkan kolom atau index baru terlebih dahulu (*expand*) sambil menjaga kolom lama tetap terisi konsisten, pindahkan seluruh pembaca dan penulis ke NestJS, dan barulah hapus kolom lama (*contract*) setelah Express benar-benar dimatikan. Tanpa disiplin ini, menyalakan kill switch saat insiden justru menghasilkan error `500` di Express lama karena struktur baris yang berubah.

### Anti-Corruption Layer (ACL) dua arah

**Anti-Corruption Layer (ACL)** adalah lapisan penerjemah di batas sistem agar struktur dan istilah legacy tidak merusak model domain baru. Dalam kode, ACL biasanya berupa kombinasi [Adapter](../../../05-lampiran/glosarium.md#adapter), mapper, dan validator skema.

Tanpa ACL, field `nominal_rp`, `tgl_jam`, dan `kode_status` akan bocor ke service booking, billing, refund, hingga modul AI. Ketika kontrak lama akhirnya dipensiunkan, refactor menyentuh seluruh codebase. Dengan ACL dua arah, translasi dikunci di satu batas:

- **Inbound (`toDomain`):** membersihkan string rupiah, mengonversi WIB ke ISO-8601 [UTC](../../../05-lampiran/glosarium.md#utc), dan memetakan kode angka ke enum eksplisit.
- **Outbound (`toLegacyResponse`):** memformat ulang `DomainBooking` menjadi JSON persis seperti kontrak Express lama.

Kontrak tipe dan mapper pada `kode/antrerapi-legacy/src/legacy-acl.service.ts`:

```typescript
// File: src/legacy-acl.service.ts
export interface LegacyBookingPayload {
  kode_booking: string;
  slug_usaha: string;
  nominal_rp: string;
  tgl_jam: string; // DD/MM/YYYY HH:mm dalam WIB (+07:00)
  kode_status: 0 | 1 | 9;
}

export interface DomainBooking {
  bookingCode: string;
  tenantSlug: string;
  amountIdr: number;
  startsAtUtc: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
}
```

Translasi inbound `toDomain`:

```typescript
// File: src/legacy-acl.service.ts
  toDomain(legacy: LegacyBookingPayload): DomainBooking {
    const cleanDigits = legacy.nominal_rp.replace(/[^0-9]/g, '');
    if (!cleanDigits) {
      throw new BadRequestException('Format nominal_rp tidak valid');
    }
    const amountIdr = Number.parseInt(cleanDigits, 10);

    const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(legacy.tgl_jam);
    if (!match) {
      throw new BadRequestException('Format tgl_jam harus DD/MM/YYYY HH:mm');
    }
    const [, dd, mm, yyyy, hh, min] = match;
    const isoWib = `${yyyy}-${mm}-${dd}T${hh}:${min}:00+07:00`;
    const startsAtUtc = new Date(isoWib).toISOString();

    const statusMap: Record<LegacyBookingPayload['kode_status'], DomainBooking['status']> = {
      0: 'PENDING',
      1: 'CONFIRMED',
      9: 'CANCELLED',
    };

    return {
      bookingCode: legacy.kode_booking,
      tenantSlug: legacy.slug_usaha,
      amountIdr,
      startsAtUtc,
      status: statusMap[legacy.kode_status],
    };
  }
```

Translasi outbound `toLegacyResponse`:

```typescript
// File: src/legacy-acl.service.ts
  toLegacyResponse(domain: DomainBooking): LegacyBookingPayload {
    const d = new Date(domain.startsAtUtc);
    const wibMs = d.getTime() + 7 * 60 * 60 * 1000;
    const wib = new Date(wibMs);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tgl_jam = `${pad(wib.getUTCDate())}/${pad(wib.getUTCMonth() + 1)}/${wib.getUTCFullYear()} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}`;
    const formatted = domain.amountIdr.toLocaleString('id-ID');
    const reverseStatus: Record<DomainBooking['status'], 0 | 1 | 9> = {
      PENDING: 0,
      CONFIRMED: 1,
      CANCELLED: 9,
    };

    return {
      kode_booking: domain.bookingCode,
      slug_usaha: domain.tenantSlug,
      nominal_rp: `Rp ${formatted}`,
      tgl_jam,
      kode_status: reverseStatus[domain.status],
    };
  }
```

Perhatikan empat **edge case nyata** pada implementasi minimal tersebut:

1. **Parsing nominal dengan `replace(/[^0-9]/g, '')`:** aman untuk `"Rp 85.000"`, tetapi mengubah `"Rp 85.000,00"` menjadi `8500000` (100 kali lipat) dan menghilangkan tanda minus pada `"-Rp 50.000"`. Di Capstone AntreRapi, nominal bisnis memakai integer/`bigint` agar konsisten tanpa risiko floating-point.
2. **Validasi kalender dan zona waktu tenant:** regex hanya mengecek jumlah digit, bukan validitas tanggal (`"31/02/2026 25:99"` tetap lolos lalu memicu `RangeError`). Selain itu, offset `+07:00` (WIB) dikodekan keras; tenant di Denpasar (`Asia/Makassar`, WITA `+08:00`) atau Jayapura (`Asia/Jayapura`, WIT `+09:00`) memerlukan offset dari profil tenant.
3. **Ketiadaan validasi runtime di controller:** type `LegacyBookingPayload` hilang saat compile. Jika caller mengirim `kode_status: 2` atau `nominal_rp: 85000` (number), tanpa validator runtime seperti Zod (yang sudah terpasang di `package.json`), `status` menjadi `undefined` atau `replace` melempar `TypeError` (`500`).
4. **Ketergantungan ICU pada `toLocaleString('id-ID')`:** container minimal tanpa full-ICU dapat mengubah pemisah titik menjadi koma. Di production, pakai formatter angka deterministik atau pastikan image runtime menyertakan full-ICU.

Trik penting di `toLegacyResponse` adalah menggeser epoch UTC sebesar `+7` jam lalu membaca `getUTCDate()`/`getUTCHours()`. Pendekatan ini menjaga output `DD/MM/YYYY HH:mm` independen dari zona waktu OS container.

### Shadow mode, parity check, dan contract test

Dua contoh data buatan tidak cukup mengungkap semua keanehan payload Express lama. Dua lapis pengamanan berikut wajib berjalan selama migrasi:

1. **Shadow mode:** router mengembalikan respons Express ke pengguna sekaligus menyalin request secara asinkron ke handler NestJS untuk dibandingkan lewat parity check. Untuk operasi baca (`GET`), ini aman. Untuk operasi tulis (`POST`/`PUT`/`DELETE`), jangan menulis ganda ke database yang sama; jalankan dry-run translasi atau replay di lingkungan terisolasi agar tidak muncul data duplikat.
2. **Contract test berkelanjutan:** mengunci kontrak JSON lama di CI agar perubahan nama field atau tipe (misalnya `kode_status: 1` menjadi `"1"`) langsung menggagalkan build.

Metode `checkParity` di `kode/antrerapi-legacy/src/legacy-acl.service.ts`:

```typescript
// File: src/legacy-acl.service.ts
  checkParity(legacyOutput: Record<string, unknown>, newOutput: Record<string, unknown>): string[] {
    const diffs: string[] = [];
    for (const key of Object.keys(legacyOutput)) {
      if (legacyOutput[key] !== newOutput[key]) {
        diffs.push(key);
      }
    }
    return diffs;
  }
```

Bandingkan kode ini dengan `solusi/latihan-3/legacy-contract-parity.test.ts`: loop hanya pada `Object.keys(legacyOutput)` akan melewatkan field ekstra yang bocor di `newOutput`. Pendekatan gabungan key (`new Set([...Object.keys(legacy), ...Object.keys(candidate)])`) menangkap field yang hilang sekaligus field tambahan. Untuk objek bertingkat (nested object/array), gunakan perbandingan rekursif dengan allowlist field volatil seperti `generated_at` atau `request_id`.

Perbedaan utama antara unit test biasa dan **contract test** terletak pada fokus perlindungannya. Unit test memverifikasi logika internal seperti rumus konversi zona waktu, sedangkan contract test mengunci ekspektasi konsumen eksternal (widget lama) terhadap empat perubahan pemecah kontrak yang paling sering terjadi saat migrasi:

1. **Penghapusan atau pergantian nama field:** misalnya `kode_booking` berubah menjadi `bookingCode`.
2. **Pergeseran tipe data:** misalnya `kode_status: 1` (number) berubah menjadi `"1"` (string) atau `nominal_rp: "Rp 85.000"` berubah menjadi `85000`.
3. **Perubahan format representasi:** misalnya `"17/08/2026 10:00"` berubah menjadi `"2026-08-17T03:00:00.000Z"` sehingga parser tanggal di browser widget menampilkan `Invalid Date`.
4. **Perubahan kode status HTTP:** misalnya endpoint yang sebelumnya selalu mengembalikan `200`/`201` tiba-tiba mengembalikan `204 No Content` atau `422` alih-alih `400`, membuat cabang `if (res.status === 200)` di JavaScript widget lama gagal.

Menyimpan rekaman sampel respons Express lama (setelah seluruh data pribadi dianonimisasi) sebagai fixture contract test di repository membuat CI langsung menolak setiap perubahan tidak sengaja.

> [!CAUTION]
> **Keamanan:** Saat mencatat parity diff ke log, jangan menulis body mentah yang berisi nomor telepon, nama pelanggan, atau nominal transaksi. Catat nama field yang berbeda (`diffs`), kode status HTTP, dan correlation ID saja sesuai prinsip minimasi data UU PDP.

### Timeout, retry selektif, dan circuit breaker

Panggilan HTTP ke server Express lama atau vendor eksternal rawan hang, packet drop, dan lonjakan latensi. Tiga mekanisme berikut mencegah kegagalan berantai:

1. **Timeout eksplisit:** setiap panggilan keluar wajib memiliki batas waktu (mis. 2–5 detik pada API sinkron) memakai `AbortSignal.timeout(ms)` agar socket tidak menggantung tanpa batas.
2. **Retry terbatas dengan exponential backoff dan jitter:** hanya untuk gangguan transient (timeout, HTTP `502`/`503`/`504`) dengan jeda meningkat secara eksponensial (mis. `delay = min(cap, base * 2^attempt)`) dikalikan atau diacak dalam rentang jitter (full jitter: `Math.random() * delay`). Tanpa jitter, ratusan instance client yang mengalami timeout bersamaan akan mengulang request pada detik yang persis sama sehingga memicu **retry storm** yang merobohkan server legacy tepat saat sedang mencoba pulih. **Aturan mutlak:** retry hanya aman pada operasi idempotent (RFC 9110) atau `POST` yang membawa [idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) yang dideduplikasi server tujuan.
3. **Circuit breaker:** state machine tiga keadaan untuk fail-fast saat dependency terus gagal.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN : Kegagalan berturut-turut mencapai ambang
    OPEN --> HALF_OPEN : Cooldown berakhir
    HALF_OPEN --> CLOSED : Request uji coba berhasil
    HALF_OPEN --> OPEN : Request uji coba gagal
```

Pada `CLOSED`, request berjalan normal dan kegagalan dihitung. Saat mencapai ambang, state menjadi `OPEN` sehingga request langsung ditolak `ServiceUnavailableException` (`503`) selama masa cooldown. Setelah cooldown lewat, state beralih ke `HALF_OPEN` untuk satu percobaan pemulihan: berhasil kembali `CLOSED`, gagal kembali `OPEN`.

Implementasi di `kode/antrerapi-legacy/src/legacy-acl.service.ts`:

```typescript
// File: src/legacy-acl.service.ts
  async callFlakyVendor<T>(
    operation: () => Promise<T>,
    options: { idempotent: boolean; maxRetries: number; nowMs?: number; cooldownMs?: number },
  ): Promise<T> {
    const now = options.nowMs ?? Date.now();
    const cooldown = options.cooldownMs ?? 10_000;

    if (this.breakerState === 'OPEN') {
      if (now - this.openedAtMs < cooldown) {
        throw new ServiceUnavailableException('Circuit breaker OPEN untuk vendor legacy');
      }
      this.breakerState = 'HALF_OPEN';
    }

    const attempts = options.idempotent ? options.maxRetries + 1 : 1;
    let lastError: unknown;

    for (let i = 0; i < attempts; i++) {
      try {
        const res = await operation();
        this.breakerState = 'CLOSED';
        this.consecutiveFailures = 0;
        return res;
      } catch (err) {
        lastError = err;
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= 3) {
          this.breakerState = 'OPEN';
          this.openedAtMs = now;
        }
      }
    }

    throw lastError;
  }
```

Beberapa catatan jujur dari kode ringkas ini:

- `options.idempotent` mencegah retry otomatis pada operasi non-idempotent berapa pun `maxRetries`.
- `options.nowMs` memungkinkan test memajukan waktu deterministik tanpa `sleep`.
- Karena `this.consecutiveFailures++` dieksekusi di tiap attempt loop, satu pemanggilan `idempotent: true` dengan `maxRetries: 2` yang terus gagal langsung membuka sirkuit (threshold `>= 3`). Di production, tentukan tegas apakah threshold menghitung attempt atau operasi logis gagal, serta keluar dari loop bila sirkuit baru terbuka.
- Versi production masih perlu menambah jeda backoff + jitter, filter error agar `4xx` tidak membuka breaker, single-probe lock di `HALF_OPEN` agar request paralel tidak menembus serentak, dan `AbortSignal.timeout()` pada fetch aktual.

### Batas simulasi lokal vs infrastruktur production

| Komponen | Simulasi offline di `kode/antrerapi-legacy` | Production AntreRapi |
|---|---|---|
| Express/JS legacy | Target string `'express-legacy'` dan payload contoh | Server Express terpisah di balik reverse proxy/gateway |
| Feature flag & kill switch | `Set<string>` dan boolean di memori | Redis/database/layanan flag lintas instance |
| Validasi input | Type compile-time TypeScript | Skema Zod Standard Schema (HTTP `400`/RFC 9457) |
| Vendor & circuit breaker | Closure async dengan `nowMs` injeksi | HTTP client ber-timeout, backoff + jitter, filter `5xx`, lock `HALF_OPEN` |
| Parity check | Fungsi sinkron di unit/integration test | Pipeline shadow async dengan log tersanitasi |

Simulasi offline membuat test CI selesai dalam hitungan detik tanpa layanan eksternal hidup, tetapi seluruh kolom kanan wajib dipenuhi saat dibawa ke production.

## Praktik

Bagian ini menelusuri kode aktual di `kode/antrerapi-legacy/` hingga menjalankan pengujian otomatis.

### Langkah 1 · Struktur project dan versi dependency

```text
48-integrasi-dan-modernisasi-legacy/
├── README.md
├── kode/
│   ├── uji.ps1
│   └── antrerapi-legacy/
│       ├── package.json
│       ├── pnpm-lock.yaml
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── app.module.ts
│       │   ├── legacy-acl.service.ts
│       │   ├── legacy-bridge.controller.ts
│       │   └── main.ts
│       └── test/
│           └── legacy-acl.spec.ts
└── solusi/
    ├── latihan-1/
    ├── latihan-2/
    ├── latihan-3/
    └── latihan-4/
```

Seluruh dependency pada `kode/antrerapi-legacy/package.json` di-pin tanpa wildcard:

```json
{
  "name": "antrerapi-legacy",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@nestjs/testing": "12.6.3",
    "@swc/core": "1.16.30",
    "@types/node": "26.6.11",
    "@types/supertest": "7.2.1",
    "supertest": "7.3.2",
    "typescript": "7.0.2",
    "unplugin-swc": "2.0.0",
    "vitest": "5.1.2"
  }
}
```

Project memakai ESM (`"type": "module"`), NestJS `12.6.3`, TypeScript `7.0.2`, Zod `4.6.7`, dan Vitest `5.1.2` dengan `unplugin-swc`. Pada `kode/antrerapi-legacy/tsconfig.json`, mode `"strict": true` dan `"emitDecoratorMetadata": true` aktif:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "outDir": "./dist",
    "rootDir": ".",
    "strict": true,
    "noImplicitOverride": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

`tsconfig.build.json` hanya mengompilasi `src/**/*.ts` ke `./dist`, sedangkan `vitest.config.ts` memakai SWC untuk memproses metadata decorator saat test:

```typescript
// File: vitest.config.ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    include: ['test/**/*.spec.ts'],
  },
});
```

### Langkah 2 · Merancang `LegacyAclService`

`LegacyAclService` (`src/legacy-acl.service.ts`) adalah provider `@Injectable()` yang menampung:

- Translasi dua arah `toDomain` dan `toLegacyResponse` (melempar `BadRequestException` jika format nominal atau tanggal invalid).
- Router Strangler Fig (`routeTarget`, `setGlobalKillSwitch`) dengan default tenant pilot `'salon-melati'`.
- Pemeriksa paritas `checkParity`.
- Wrapper `callFlakyVendor` dan `getBreakerState` untuk circuit breaker tiga state.

Di sistem production yang lebih besar, pecah kelas ini menjadi tiga provider terpisah (`LegacyBookingMapper`, `StranglerRouterService`, `VendorResilienceClient`) agar mudah diuji dan dirawat secara independen.

### Langkah 3 · Mengekspos `/api/legacy/*` dan merakit modul

`LegacyBridgeController` menjadi gerbang HTTP untuk lookup routing dan translasi round-trip:

```typescript
// File: src/legacy-bridge.controller.ts
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { LegacyAclService, type LegacyBookingPayload } from './legacy-acl.service.js';

@Controller('api/legacy')
export class LegacyBridgeController {
  constructor(private readonly acl: LegacyAclService) {}

  @Get('route/:tenantSlug')
  resolveRoute(@Param('tenantSlug') tenantSlug: string) {
    return { tenantSlug, target: this.acl.routeTarget(tenantSlug) };
  }

  @Post('bookings/translate')
  translateBooking(@Body() payload: LegacyBookingPayload) {
    const domain = this.acl.toDomain(payload);
    const roundTrip = this.acl.toLegacyResponse(domain);
    return { domain, legacyContract: roundTrip };
  }
}
```

Kata kunci `type` pada `type LegacyBookingPayload` wajib agar import interface tidak tertinggal sebagai referensi runtime pada ESM dengan `emitDecoratorMetadata`. `AppModule` dan `main.ts` merakit aplikasi:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { LegacyAclService } from './legacy-acl.service.js';
import { LegacyBridgeController } from './legacy-bridge.controller.js';

@Module({
  controllers: [LegacyBridgeController],
  providers: [LegacyAclService],
  exports: [LegacyAclService],
})
export class AppModule {}
```

```typescript
// File: src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
```

### Langkah 4 · Menulis test integrasi NestJS

Suite `test/legacy-acl.spec.ts` memakai `@nestjs/testing`, Supertest, dan Vitest untuk menguji container DI NestJS secara nyata pada tiga skenario:

- **Translasi round-trip dan parity:** `POST /api/legacy/bookings/translate` mengembalikan status `201` (perilaku default `@Post()` di NestJS). Assertion memastikan `domain` sudah bersih (`amountIdr: 85000`, `startsAtUtc: '2026-08-17T03:00:00.000Z'`, `status: 'CONFIRMED'`) dan `acl.checkParity(legacyInput, res.body.legacyContract)` mengembalikan array kosong `[]`.
- **Strangler Fig dan reset state:** setelah menyalakan `acl.setGlobalKillSwitch(true)` untuk membuktikan `salon-melati` seketika beralih kembali ke `'express-legacy'`, test wajib memanggil `acl.setGlobalKillSwitch(false)` di akhir kasus agar state singleton `LegacyAclService` tidak mencemari pengujian berikutnya.
- **Transisi circuit breaker deterministik:** dengan `nowMs: 1000` dan `cooldownMs: 5000`, satu panggilan gagal dengan `maxRetries: 2` menjalankan tiga attempt dan langsung membuka sirkuit (`OPEN`). Panggilan pada `nowMs: 2000` ditolak seketika sebelum menyentuh callback (`rejects.toThrow(/OPEN/)`), lalu panggilan pada `nowMs: 7000` (tepat `6000 ms` setelah dibuka, melampaui cooldown) masuk ke `HALF_OPEN`, berhasil, dan mengembalikan state ke `CLOSED`.

```typescript
// File: test/legacy-acl.spec.ts
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LegacyAclService } from '../src/legacy-acl.service.js';

describe('LegacyBridgeController & ACL (Modul 48)', () => {
  let app: INestApplication;
  let acl: LegacyAclService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    acl = moduleRef.get(LegacyAclService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('menerjemahkan payload Express legacy ke domain bersih dan menjaga kontrak respons lama', async () => {
    const legacyInput = {
      kode_booking: 'BK-LAMA-01',
      slug_usaha: 'salon-melati',
      nominal_rp: 'Rp 85.000',
      tgl_jam: '17/08/2026 10:00',
      kode_status: 1 as const,
    };

    const res = await request(app.getHttpServer())
      .post('/api/legacy/bookings/translate')
      .send(legacyInput);

    expect(res.status).toBe(201);
    expect(res.body.domain).toEqual({
      bookingCode: 'BK-LAMA-01',
      tenantSlug: 'salon-melati',
      amountIdr: 85000,
      startsAtUtc: '2026-08-17T03:00:00.000Z',
      status: 'CONFIRMED',
    });
    expect(acl.checkParity(legacyInput, res.body.legacyContract)).toEqual([]);
  });

  it('mengalihkan trafik Strangler Fig per tenant dan menghormati global kill switch', async () => {
    const r1 = await request(app.getHttpServer()).get('/api/legacy/route/salon-melati');
    const r2 = await request(app.getHttpServer()).get('/api/legacy/route/kumis-rapi');
    expect(r1.body.target).toBe('nestjs-acl');
    expect(r2.body.target).toBe('express-legacy');

    acl.setGlobalKillSwitch(true);
    const r3 = await request(app.getHttpServer()).get('/api/legacy/route/salon-melati');
    expect(r3.body.target).toBe('express-legacy');
    acl.setGlobalKillSwitch(false);
  });

  it('membuka circuit breaker setelah 3 kegagalan dan memulihkan lewat HALF_OPEN', async () => {
    await expect(
      acl.callFlakyVendor(
        async () => {
          throw new Error('503');
        },
        { idempotent: true, maxRetries: 2, nowMs: 1000, cooldownMs: 5000 },
      ),
    ).rejects.toThrow('503');

    expect(acl.getBreakerState()).toBe('OPEN');

    await expect(
      acl.callFlakyVendor(async () => 'ok', { idempotent: true, maxRetries: 0, nowMs: 2000, cooldownMs: 5000 }),
    ).rejects.toThrow(/OPEN/);

    const recovered = await acl.callFlakyVendor(async () => 'ok', {
      idempotent: true,
      maxRetries: 0,
      nowMs: 7000,
      cooldownMs: 5000,
    });
    expect(recovered).toBe('ok');
    expect(acl.getBreakerState()).toBe('CLOSED');
  });
});
```

### Menjalankan dan menguji

Jalankan skrip verifikasi `kode/uji.ps1` di PowerShell (menjalankan `pnpm install --frozen-lockfile`, `build`, `typecheck`, dan `test`):

```powershell
Set-Location .\03-nestjs\bagian-6-integrasi\48-integrasi-dan-modernisasi-legacy
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Lockfile is up to date, resolution step is skipped
Already up to date
Done in 878ms using pnpm v10.15.0

> antrerapi-legacy@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-legacy@0.1.0 typecheck
> tsc --noEmit

> antrerapi-legacy@0.1.0 test
> vitest run

 ✓ test/legacy-acl.spec.ts (3 tests) 446ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  04:08:54
   Duration  1.77s (import 64%, tests 29%, transform 7%)

LULUS antrerapi-legacy
```

Untuk solusi latihan mandiri, jalankan langsung dengan `node --test` dari root folder modul. Output ringkas keempat test bila dijalankan bersama adalah sebagai berikut:

```powershell
node --test .\solusi\latihan-1\acl-booking-mapper.test.ts `
  .\solusi\latihan-2\strangler-router.test.ts `
  .\solusi\latihan-3\legacy-contract-parity.test.ts `
  .\solusi\latihan-4\flaky-vendor-breaker.test.ts
```

```text
ℹ tests 4
ℹ suites 4
ℹ pass 4
ℹ fail 0
```

## Konvensi & best practice production

- **Validasi runtime dengan Zod di batas `/api/legacy/*`.** TypeScript tidak melindungi input HTTP saat runtime. Validasi pola `nominal_rp`, validitas kalender `tgl_jam`, dan himpunan `kode_status` sebelum menyentuh mapper ACL.
- **Pertahankan keamanan yang setara.** Endpoint kompatibilitas lama sering terlewat saat audit. Terapkan API key/token, isolasi tenant, dan rate limiting yang sama ketatnya dengan `/v1/*`; jangan menerima bypass header internal dari caller publik.
- **Clock injeksi dan batas timeout tegas.** Gunakan abstraksi clock untuk cooldown breaker dan perhitungan tanggal. Pasang `AbortSignal.timeout()` yang lebih pendek daripada timeout API gateway upstream.
- **Observability dengan kardinalitas aman.** Pantau metrik routing target, jumlah parity diff, status breaker, dan latensi p95 vendor. Jangan menjadikan `tenantId` atau `tenantSlug` sebagai label Prometheus karena ribuan tenant dikalikan puluhan endpoint dan bucket histogram akan menghabiskan memori server metrik secara eksponensial; simpan identitas tenant di log terstruktur dan trace OpenTelemetry.
- **Graceful shutdown selama rolling deploy.** Saat Cloud Run atau Kubernetes mengganti container bridge `/api/legacy/*`, aktifkan `app.enableShutdownHooks()` di `main.ts` agar request yang sedang menunggu respons upstream legacy selesai diproses sebelum socket HTTP ditutup dan tidak berubah menjadi spike error `502` pada pelanggan.
- **Uji rollback kill switch dan tetapkan jadwal sunset.** Kill switch harus pernah dilatih di staging sebelum dipakai di insiden nyata. Catat target tanggal penghapusan container Express lama setelah nol trafik selama 30 hari.
- **Penamaan dan komentar.** Identifier memakai bahasa Inggris (`LegacyAclService`, `DomainBooking`) dengan field wire tetap mengikuti sistem lama. Komentar di materi ini berbahasa Indonesia, tetapi banyak tim memakai bahasa Inggris di repository kerja.

> [!IMPORTANT]
> **Di production:** Jangan pernah melakukan retry otomatis pada `POST` non-idempotent ke sistem legacy ketika mengalami timeout, karena request pertama mungkin sudah diproses di sistem lama dan retry akan menciptakan booking ganda.

## Kesalahan umum (anti-pattern)

### 1. Membocorkan tipe `snake_case` legacy ke service domain NestJS

```typescript
// File: src/booking.service.ts (salah)
import type { LegacyBookingPayload } from './legacy-acl.service.js';

export class BookingService {
  calculateDeposit(payload: LegacyBookingPayload): number {
    const raw = Number(payload.nominal_rp.replace(/[^0-9]/g, ''));
    return payload.kode_status === 1 ? Math.floor(raw * 0.3) : 0;
  }
}
```

Akibatnya: setiap perubahan kontrak legacy memaksa refactor di seluruh service domain, billing, dan test bisnis, serta menyebarkan parsing string uang yang rawan bug.

```typescript
// File: src/booking.service.ts (benar)
import type { DomainBooking } from './legacy-acl.service.js';

export class BookingService {
  calculateDeposit(booking: DomainBooking): number {
    if (booking.status !== 'CONFIRMED') return 0;
    return Math.floor((booking.amountIdr * 30) / 100);
  }
}
```

> [!WARNING]
> **Jebakan:** Mengimpor tipe atau struktur snake_case legacy langsung ke service domain NestJS membuat perubahan skema legacy merusak seluruh aplikasi. Selalu isolasi terjemahan di dalam ACL.

### 2. Retry otomatis pada `POST` non-idempotent saat timeout

```typescript
// File: src/legacy-client.ts (salah)
export async function submitLegacyBooking(url: string, body: unknown) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { method: 'POST', body: JSON.stringify(body) });
      if (res.ok) return await res.json();
    } catch {
      // Ulangi tanpa kepastian apakah server lama sudah menyimpan data
    }
  }
  throw new Error('Gagal mengirim booking');
}
```

Akibatnya: timeout setelah server lama mem-commit transaksi memicu booking ganda saat percobaan berikutnya dikirim.

```typescript
// File: src/legacy-client.ts (benar)
export async function submitLegacyBookingIdempotent(
  url: string,
  body: unknown,
  idempotencyKey: string,
  acl: LegacyAclService,
) {
  return acl.callFlakyVendor(
    async () => {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(3000),
      });
      if (res.status >= 500) throw new Error(`Transient HTTP ${res.status}`);
      if (!res.ok) throw new Error(`Non-retryable HTTP ${res.status}`);
      return res.json();
    },
    { idempotent: true, maxRetries: 2 },
  );
}
```

Jika server lama belum mendukung deduplikasi `idempotency-key`, set `idempotent: false` (`maxRetries: 0`) lalu rekonsiliasi status lewat endpoint `GET`.

### 3. Parity check sepihak yang melewatkan field ekstra

```typescript
// File: src/parity.ts (salah)
export function hasParity(
  legacy: Record<string, unknown>,
  candidate: Record<string, unknown>,
): boolean {
  return Object.keys(legacy).every((key) => legacy[key] === candidate[key]);
}
```

Akibatnya: field internal baru yang tidak sengaja bocor (misalnya `staff_phone` atau `internal_note`) tetap lolos dengan hasil `true`.

```typescript
// File: src/parity.ts (benar)
export function diffContractKeys(
  legacy: Record<string, unknown>,
  candidate: Record<string, unknown>,
): string[] {
  const keys = new Set([...Object.keys(legacy), ...Object.keys(candidate)]);
  const mismatches: string[] = [];
  for (const key of keys) {
    if (legacy[key] !== candidate[key]) mismatches.push(key);
  }
  return mismatches;
}
```

Untuk JSON bertingkat, lanjutkan dengan perbandingan rekursif disertai allowlist field volatil.

### 4. Membiarkan error `4xx` membuka circuit breaker tanpa timeout

```typescript
// File: src/vendor-wrapper.ts (salah)
async function fetchVendorDetail(url: string, acl: LegacyAclService) {
  return acl.callFlakyVendor(
    async () => {
      const res = await fetch(url); // Tanpa timeout!
      if (!res.ok) throw new Error(`Vendor error ${res.status}`);
      return res.json();
    },
    { idempotent: true, maxRetries: 2 },
  );
}
```

Akibatnya: beberapa kesalahan input pengguna (`404`) berturut-turut membuka sirkuit dan memblokir seluruh tenant yang sehat; request juga bisa menggantung tanpa batas waktu.

```typescript
// File: src/vendor-wrapper.ts (benar)
async function fetchVendorDetailSafe(url: string, acl: LegacyAclService) {
  return acl.callFlakyVendor(
    async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (res.status >= 400 && res.status < 500) {
        return { ok: false as const, status: res.status };
      }
      if (!res.ok) throw new Error(`Transient HTTP ${res.status}`);
      return { ok: true as const, data: await res.json() };
    },
    { idempotent: true, maxRetries: 2 },
  );
}
```

### 5. Parsing uang dengan `parseFloat` dan tanggal tanpa offset

```typescript
// File: src/naive-mapper.ts (salah)
function parseNaive(nominalRp: string, tglJam: string) {
  const amount = Number.parseFloat(nominalRp.replace('Rp ', '')); // "85.000" -> 85!
  const [date, time] = tglJam.split(' ');
  const [dd, mm, yyyy] = date.split('/');
  const startsAtUtc = new Date(`${yyyy}-${mm}-${dd}T${time}:00`).toISOString();
  return { amount, startsAtUtc };
}
```

Akibatnya: `"Rp 85.000"` terbaca `85` rupiah, dan jadwal pukul `10:00 WIB` tersimpan sebagai `10:00 UTC` (`17:00 WIB`) di server yang berjalan dalam UTC.

```typescript
// File: src/strict-mapper.ts (benar)
function parseStrictWibIdr(nominalRp: string, tglJam: string) {
  const digits = nominalRp.replace(/[^0-9]/g, '');
  if (!digits || /[.,]\d{2}$/.test(nominalRp.trim())) {
    throw new Error('Nominal rupiah tidak valid atau mengandung sen tak terduga');
  }
  const amountIdr = Number.parseInt(digits, 10);
  const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(tglJam);
  if (!match) throw new Error('Format tgl_jam harus DD/MM/YYYY HH:mm');
  const [, dd, mm, yyyy, hh, min] = match;
  const parsed = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00+07:00`);
  if (Number.isNaN(parsed.getTime())) throw new Error('Tanggal kalender tidak valid');
  return { amountIdr, startsAtUtc: parsed.toISOString() };
}
```

Di production, verifikasi ulang komponen hari/bulan/tahun hasil konversi agar tanggal mustahil seperti `31/02/2026` tidak bergeser diam-diam ke Maret oleh parser JavaScript.

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, tenant perintis seperti `salon-melati` sudah menanamkan URL widget Express lama di website dan link bio media sosial. Meminta pemilik UMKM mengganti kode embed secara serentak tidak realistis.

Dengan Strangler Fig dan ACL, tim backend kecil dapat memigrasikan sistem dalam jadwal terukur:

1. **Minggu 1–2:** pasang `/api/legacy/*` di NestJS beserta contract test dari sampel data teranonimisasi dan jalankan shadow read untuk `salon-melati`.
2. **Minggu 3:** aktifkan feature flag `salon-melati` ke `nestjs-acl`, pantau error `5xx`, latensi p95, dan umpan balik resepsionis selama tujuh hari penuh termasuk akhir pekan, setelah melatih kill switch di staging.
3. **Minggu 4–6:** pindahkan gelombang berikutnya (`kumis-rapi`, `spa-teratai`). Untuk `spa-teratai` di Denpasar (`Asia/Makassar`), offset WITA `+08:00` wajib terverifikasi sebelum flag dinyalakan.
4. **Minggu 7+:** setelah trafik Express lama nol selama 30 hari tanpa rollback, arsipkan repository Express dan jadwalkan penghentian dukungan kontrak lama.

Agar keputusan menyalakan global kill switch tidak bergantung pada tebakan subjektif saat insiden, tetapkan **pemicu rollback kuantitatif** sebelum memindahkan tenant gelombang pertama:

- Rasio error HTTP `5xx` pada `/api/legacy/*` melewati `1%` selama `5 menit` berturut-turut.
- Muncul minimal satu selisih parity pada field kritis bisnis (`nominal_rp`, `tgl_jam`, atau `kode_status`) di luar allowlist field volatil.
- Latensi p95 endpoint bridge melebihi dua kali lipat baseline layanan Express lama atau tingkat kegagalan circuit breaker terus bertahan di state `OPEN` lebih dari `3 menit`.

Mekanisme circuit breaker dan timeout ketat juga melindungi alur booking utama AntreRapi saat vendor WhatsApp atau payment gateway melambat di jam promo puncak.

## Latihan

Kerjakan empat latihan berjenjang ini tanpa melihat folder `solusi/`. Setiap solusi memakai test runner bawaan Node.js 26 LTS (`node --test`).

1. **[Dasar] Latihan 1 — ACL Booking Mapper:** Buat `mapLegacyToDomain` yang mengonversi `nominal_rp: "Rp 85.000"`, `tgl_jam: "17/08/2026 10:00"`, dan `kode_status: 1` menjadi `{ amountIdr, startsAtUtc, status }`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\acl-booking-mapper.test.ts` lulus dengan output `amountIdr: 85000`, `startsAtUtc: '2026-08-17T03:00:00.000Z'`, dan `status: 'CONFIRMED'`.

2. **[Menengah] Latihan 2 — Strangler Router:** Implementasikan class `StranglerRouter` dengan `enabledTenants` dan `killSwitch` yang merutekan tenant ke `'nestjs'` atau `'express-legacy'`, serta mengembalikan semua tenant ke `'express-legacy'` saat kill switch aktif. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\strangler-router.test.ts` lulus untuk kasus `salon-melati` aktif, `kumis-rapi` nonaktif, dan `salon-melati` saat kill switch aktif.

3. **[Menengah] Latihan 3 — Legacy Contract Parity:** Implementasikan `diffLegacyContract(legacy, candidate)` berbasis gabungan key (union key) agar field yang hilang, bergeser, maupun ekstra terdeteksi. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\legacy-contract-parity.test.ts` lulus dengan `[]` untuk respons identik dan `['nominal_rp']` saat nilai nominal berubah menjadi `'85000'`.

4. **[Tantangan] Latihan 4 — Flaky Vendor Breaker:** Bangun `SimpleBreaker` (`CLOSED`, `OPEN`, `HALF_OPEN`) dengan parameter waktu `nowMs` injeksi, ambang 2 kegagalan berturut-turut, error `CIRCUIT_OPEN` selama cooldown 5000 ms, dan pemulihan ke `CLOSED` setelah probe berhasil. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\flaky-vendor-breaker.test.ts` lulus dan memverifikasi transisi `CLOSED -> OPEN -> HALF_OPEN -> CLOSED` tanpa `setTimeout`.

## Ringkasan

- **Strangler Fig** menggantikan big-bang rewrite dengan migrasi `/api/legacy/*` bertahap per tenant, dikawal feature flag dan global kill switch untuk rollback cepat.
- Feature flag in-memory hanya cocok untuk simulasi lokal; di production multi-instance, pakai penyimpanan terpusat ber-TTL pendek.
- **Anti-Corruption Layer (ACL)** dua arah menjaga model domain NestJS tetap bersih (UTC dan integer/`bigint` rupiah) dari kontrak `snake_case` Express lama.
- Validasi runtime (Zod), cek tanggal kalender, dukungan zona waktu WITA/WIT per tenant, dan formatter angka deterministik wajib ditambahkan untuk production.
- **Shadow mode** dan **contract test** harus membandingkan gabungan key kedua objek tanpa mencatat data PII mentah ke log.
- Gunakan **timeout eksplisit** pada setiap panggilan keluar; batasi **retry** (backoff + jitter) hanya pada error transient dan operasi idempotent/ber-idempotency key.
- **Circuit breaker** (`CLOSED`, `OPEN`, `HALF_OPEN`) melindungi aplikasi dari kegagalan berantai; pastikan error bisnis `4xx` tidak membuka sirkuit.

## Referensi resmi

- [NestJS Documentation — Controllers](https://docs.nestjs.com/controllers)
- [NestJS Documentation — Validation](https://docs.nestjs.com/techniques/validation)
- [NestJS Documentation — Testing](https://docs.nestjs.com/fundamentals/testing)
- [NestJS Documentation — Lifecycle events & graceful shutdown](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [Martin Fowler — Strangler Fig Application](https://martinfowler.com/bliki/StranglerFigApplication.html)
- [Martin Fowler — Circuit Breaker](https://martinfowler.com/bliki/CircuitBreaker.html)
- [Martin Fowler — Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)
- [Microsoft Learn — Anti-Corruption Layer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)
- [RFC 9110 — HTTP Semantics (idempotent methods & status codes)](https://www.rfc-editor.org/rfc/rfc9110)
- [MDN Web Docs — `AbortSignal.timeout()`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static)
- [Node.js Documentation — Test runner (`node:test`)](https://nodejs.org/api/test.html)
- [Vitest Guide](https://vitest.dev/guide/)
- [Zod Documentation](https://zod.dev/)

## Checkpoint capstone

Terapkan modul ini pada [Capstone SaaS Booking M5](../../capstone-saas-booking/README.md):

- [ ] Endpoint `/api/legacy/*` dari prototipe Express dibungkus **Anti-Corruption Layer** dua arah sehingga domain `Booking` tetap bersih dalam `bigint`/integer rupiah dan ISO-8601 UTC.
- [ ] Trafik dialihkan bertahap dengan **Strangler Fig** berbasis feature flag per tenant (`salon-melati` pilot) dan **global kill switch** teruji.
- [ ] **Contract test** dan parity check (gabungan key, log tersanitasi tanpa PII) memastikan respons lama tidak berubah selama masa transisi.
- [ ] Panggilan upstream legacy dan vendor eksternal dilindungi **timeout**, **retry** selektif (hanya idempotent/ber-idempotency key), dan **circuit breaker** 3 state (`CLOSED`, `OPEN`, `HALF_OPEN`).
- [ ] Rencana sunset Express lama terdokumentasi dengan kriteria 30 hari nol trafik setelah seluruh tenant bermigrasi.

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
