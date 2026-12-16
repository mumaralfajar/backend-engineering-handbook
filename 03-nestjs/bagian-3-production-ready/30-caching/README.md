# Modul 30 · Caching

> **Track:** NestJS (TypeScript) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 24 & 29 (Performa query, testing lanjutan)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menerapkan pola [Cache-aside](../../../05-lampiran/glosarium.md#cache-aside) dengan [Redis](../../../05-lampiran/glosarium.md#redis) atau `@nestjs/cache-manager` serta memantau rasio [Cache hit & miss](../../../05-lampiran/glosarium.md#cache-hit-miss).
2. Membentuk kunci [Cache](../../../05-lampiran/glosarium.md#cache) berawalan tenant (`t:{tenantId}:availability:{date}:{serviceId}`) agar data antar-usaha tidak pernah tertukar.
3. Melakukan [Cache invalidation](../../../05-lampiran/glosarium.md#cache-invalidation) secara aktif ketika terjadi pembuatan, pembatalan, atau jadwal ulang booking pada tanggal terkait.
4. Mencegah [Cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) saat puluhan request datang serentak pada kunci yang baru kedaluwarsa menggunakan pola *single-flight* (`coalesce`).
5. Menggunakan HTTP `ETag` dan header `If-None-Match` (`304 Not Modified`) untuk menghemat bandwidth widget dan dashboard.

---

## Konsep

### 1. Cache-Aside, Kunci per Tenant, dan Invalidasi

Di aplikasi multi-tenant seperti AntreRapi, menyimpan cache hanya dengan kunci `availability:2026-12-10:potong` adalah bug keamanan fatal: jadwal milik `salon-melati` bisa tampil di halaman `barber-jaya`. Semua kunci cache wajib diawali `t:{tenantId}:`—bahkan helper pembentuk kunci harus melempar error bila `tenantId` kosong.

```mermaid
flowchart LR
    REQ["GET /v1/availability?date=2026-12-10&serviceId=svc-1"] --> KEY["Kunci t:salon-melati:availability:2026-12-10:svc-1"]
    KEY --> HIT{"Cache Hit?"}
    HIT -->|"Ya + If-None-Match cocok"| R304["304 Not Modified"]
    HIT -->|"Ya"| R200["200 OK (X-Cache: HIT + ETag)"]
    HIT -->|"Miss"| SF{"Single-Flight In-Progress?"}
    SF -->|"Ada"| WAIT["Tunggu Promise yang sama"]
    SF -->|"Belum"| DB["Hitung Slot dari DB -> Simpan TTL -> 200 OK"]
```

### 2. Single-Flight & HTTP `ETag`

- **Single-flight (`coalesce`):** saat 20 request masuk bersamaan ketika cache kosong, hanya 1 pemanggilan loader database yang dijalankan; 19 request lainnya ikut menunggu promise yang sama sehingga database tidak terhantam *cache stampede*.
- **`ETag` + `304 Not Modified`:** server menghitung hash deterministik (misalnya SHA-256 pendek) atas body JSON dan menaruhnya di header `ETag`. Apabila client mengirim `If-None-Match` dengan nilai yang sama, server cukup membalas `304 Not Modified` tanpa mengirim ulang payload JSON.

> [!IMPORTANT]
> **Di production:** Gunakan `@nestjs/cache-manager` dengan store Redis (`@keyv/redis` / `ioredis`), pasang TTL pendek (misalnya 30–60 detik) untuk `GET /v1/availability`, dan selalu invalidasi seluruh kunci tanggal terkait saat `POST /v1/bookings`, `reschedule`, atau `cancel` berhasil. Jangan pernah men-cache endpoint privat tanpa memisahkan kunci per `tenantId` dan `userId`.

> [!WARNING]
> **Jebakan:** Menggunakan `CacheInterceptor` bawaan NestJS pada endpoint bertenant tanpa menimpa `trackBy(context)` akan memakai URL saja sebagai kunci cache (misalnya `/v1/availability?date=2026-12-10`), sehingga header `X-Tenant-Slug` diabaikan dan data antar-tenant saling bocor!

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek NestJS 12 (`antrerapi-caching`) yang mengimplementasikan:

- `buildTenantCacheKey`: pembentuk kunci `t:{tenantId}:...` yang menolak `tenantId` kosong.
- `InMemoryTtlCacheStore`: store cache-aside dengan injectable `CACHE_CLOCK`, statistik hit/miss, invalidasi per kunci/prefix, dan mekanisme `coalesce` anti cache stampede.
- `AvailabilityController`: `GET /v1/availability` (mendukung header `ETag` / `If-None-Match` → `304`), `POST /v1/bookings` (menginvalidasi cache tanggal terkait), dan `GET /v1/cache/stats`.
- Suite uji Vitest + Supertest (`test/caching.spec.ts`) memverifikasi cache hit/miss, isolasi antar-tenant, invalidasi pasca-booking, 20 request paralel (*single-flight*), serta `304 Not Modified`.

```powershell
cd kode\antrerapi-caching
pnpm install
pnpm run build
pnpm run typecheck
pnpm test
```

---

## Konvensi & best practice production

- **Format kunci seragam:** `t:{tenantId}:{domain}:{identifier}` memudahkan audit dan penghapusan selektif di Redis.
- **Invalidasi *best-effort* + TTL pengaman:** sekalipun event invalidasi sempat tertunda, TTL 30–60 detik membatasi durasi data basi (*stale data*).
- **Jangan pakai `KEYS *` di Redis production:** gunakan nama kunci eksak atau `SCAN` / versi generasi (*cache key versioning*) per tenant agar Redis tidak terblokir.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `CacheInterceptor` default tanpa `tenantId` | Kebocoran data antar-tenant (*cross-tenant cache poisoning*) | Override `trackBy()` atau bangun kunci eksplisit `t:{tenantId}:...` |
| Tidak melakukan invalidasi saat booking dibuat | Pelanggan masih melihat slot yang baru saja terisi | Hapus kunci cache tanggal terkait setelah transaksi booking commit |
| Memanggil `REDIS KEYS *` saat invalidasi | Thread tunggal Redis macet pada traffic tinggi | Hapus kunci deterministik langsung atau naikkan epoch versi kunci |

---

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, halaman widget `salon-melati` sering dibuka puluhan calon pelanggan sekaligus setelah salon mengunggah promo di Instagram. Dengan cache-aside `t:salon-melati:availability:...` ber-TTL 60 detik, single-flight coalescing, dan invalidasi otomatis tiap kali ada booking baru, beban query PostgreSQL turun drastis tanpa mengorbankan akurasi slot.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `buildTenantCacheKey` yang memaksa prefix `t:{tenantId}:` dan melempar error bila `tenantId` kosong.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `TtlCacheAside` dengan clock yang dapat disuntikkan untuk menguji masa berlaku TTL.
3. **Latihan 3 (`solusi/latihan-3/`):** Implementasikan helper `singleFlight` agar pemanggilan paralel untuk kunci sama hanya mengeksekusi loader satu kali.
4. **Latihan 4 (`solusi/latihan-4/`):** Buat fungsi `computeEtag` (SHA-256) dan `isNotModified(ifNoneMatch, etag)` untuk respons `304`.

---

## Ringkasan dan Referensi resmi

- **Kunci wajib diawali `t:{tenantId}:`** agar cache multi-tenant aman dari kebocoran lintas usaha.
- **Invalidasi aktif + TTL pendek + single-flight** menjaga konsistensi slot dan melindungi database dari stampede.
- **`ETag` / `If-None-Match`** mengurangi payload berulang ke widget dan dashboard.
- Referensi resmi:
  - [NestJS Docs: Caching](https://docs.nestjs.com/techniques/caching)
  - [MDN: HTTP ETag & Conditional Requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/ETag)
  - [Redis Docs: Cache Invalidation & Patterns](https://redis.io/glossary/cache-invalidation/)

---

## Checkpoint capstone

- [x] Cache `GET /v1/availability` berawalan `t:{tenantId}:`, invalidasi saat booking dibuat/dibatalkan, proteksi single-flight, dan dukungan `ETag` telah diimplementasikan pada [Capstone SaaS Booking Multi-tenant Milestone M2](../../capstone-saas-booking/README.md).

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
