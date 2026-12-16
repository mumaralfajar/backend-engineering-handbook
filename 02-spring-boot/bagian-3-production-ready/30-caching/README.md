# Modul 30 · Caching

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 23–25 (ORM, performa, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menerapkan abstraksi [cache](../../../05-lampiran/glosarium.md#cache) Spring (`@EnableCaching`, `@Cacheable`, `@CacheEvict`, `@CachePut`) dengan pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside).
2. Membedakan Caffeine (in-process L1) dan [Redis](../../../05-lampiran/glosarium.md#redis) (terdistribusi L2), termasuk strategi TTL, serialisasi, dan pemantauan [cache hit/miss](../../../05-lampiran/glosarium.md#cache-hit-miss).
3. Mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) memakai single-flight coalescing serta melakukan [cache invalidation](../../../05-lampiran/glosarium.md#cache-invalidation) tepat saat data berubah.
4. Menegakkan aturan perbankan inti: hanya cache data referensi (parameter produk, kalender libur), sedangkan saldo, hold, limit harian, dan jurnal **tidak pernah** di-cache (`Cache-Control: no-store`).

---

## Konsep

### 1. Abstraksi Spring Cache, Caffeine vs Redis & Single-Flight

```mermaid
flowchart LR
    REQ["GET /api/v1/products/TAB-KENARI"] --> HIT{"Ada di Cache & Belum TTL?"}
    HIT -->|"Cache Hit"| RET["Kembalikan Parameter Produk"]
    HIT -->|"Cache Miss"| SF["Single-Flight Coalescing"]
    SF --> DB["Baca Storage / DB Sekali"]
    DB --> PUT["Simpan ke Cache (TTL 5 Menit)"]
    PUT --> RET
```

- **Caffeine (`spring-boot-starter-cache` + `caffeine`):** sangat cepat (mikrodetik, dalam memori JVM), cocok untuk data referensi ber-TTL pendek per instance.
- **Redis (`spring-boot-starter-data-redis`):** dibagikan antar-instance aplikasi sehingga `CacheEvict` pada satu pod langsung dirasakan pod lain.
- **Single-flight coalescing:** ketika seribu request datang bersamaan saat entri cache baru saja kedaluwarsa, hanya satu request yang mengambil data ke sumber utama sementara sisanya menunggu hasil `CompletableFuture` yang sama.

### 2. Batas Keras Caching di Core Banking

- **Boleh di-cache (TTL 5 menit + evict on update):** parameter produk tabungan (`TAB-KENARI`, suku bunga, biaya admin) dan kalender hari libur nasional.
- **Haram di-cache:** saldo rekening, nominal hold transaksi, sisa limit transfer harian, dan jurnal akuntansi. Endpoint saldo wajib menyertakan header `Cache-Control: no-store`.

> [!IMPORTANT]
> **Di production:** Aktifkan `spring-boot-starter-cache` dengan Caffeine atau Redis (`RedisCacheManager` ber-TTL eksplisit), konfigurasikan serialisasi JSON yang aman untuk record/DTO, dan selalu pasang `@CacheEvict` pada endpoint mutasi parameter produk (`PUT /api/v1/products/{code}`).

> [!WARNING]
> **Jebakan:** Memasang `@Cacheable` pada metode `getAccountBalance()` membuat nasabah tetap melihat saldo lama setelah transfer keluar atau penarikan tunai, sehingga membuka peluang double-spending atau kebingungan operasional cabang.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-caching`) yang mengimplementasikan:

- `KenariProductCacheService`: cache data referensi produk bertipe `Clock` (TTL 5 menit), metrik hit/miss, `evict(code)` saat `PUT`, dan single-flight coalescing memakai `ConcurrentHashMap<String, CompletableFuture<...>>`.
- `KenariLiveBalanceService`: pembacaan saldo rekening langsung tanpa cache.
- `KenariCachingController`: `GET /api/v1/products/{code}`, `PUT /api/v1/products/{code}` (memperbarui dan meng-evict cache), serta `GET /api/v1/accounts/{accountNumber}/balance` dengan header `Cache-Control: no-store`.
- `BankCachingApplicationTests`: memverifikasi cache hit/miss, kedaluwarsa TTL via `Clock`, invalidasi langsung saat `PUT`, single-flight pada beban konkuren, serta kebijakan `no-store` pada saldo.

```powershell
cd kode\bank-caching
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Selalu tentukan TTL eksplisit:** jangan pernah memakai cache tanpa batas waktu untuk data yang bisa berubah.
- **Evict setelah transaksi database commit:** hindari meng-evict cache sebelum commit agar pembacaan ulang tidak memuat data lama.
- **Pisahkan cache key berdasarkan tenant atau versi skema DTO:** mencegah error deserialisasi saat deployment bertahap.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Meng-cache saldo atau limit harian | Saldo tidak akurat dan risiko penarikan berlebih | Baca saldo langsung dari sumber transaksi dengan `Cache-Control: no-store` |
| Tidak melakukan evict saat parameter produk diubah | Cabang masih memakai tarif/limit lama hingga TTL habis | Panggil `@CacheEvict` setiap kali `BACK_OFFICE` memperbarui produk |
| Membiarkan ratusan request miss menembus DB bersamaan | Lonjakan beban DB (cache stampede) saat TTL habis | Terapkan single-flight atau `sync = true` pada `@Cacheable` |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, parameter produk `TAB-KENARI` dibaca ribuan kali per menit oleh layar teller dan validasi transfer sehingga aman di-cache dengan TTL 5 menit serta di-evict otomatis ketika `BACK_OFFICE` mengubah limit harian. Sebaliknya, setiap pengecekan saldo rekening `9010000017` selalu melewati jalur live tanpa cache dan mengembalikan header `Cache-Control: no-store`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `ProductTtlCache` dengan `Clock` yang dapat disuntikkan dan TTL 5 menit.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `CacheEvictionGuard` yang menghapus entri cache seketika saat parameter produk diperbarui.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `SingleFlightLoader` memakai `CompletableFuture` agar beban konkuren pada key yang sama hanya memanggil loader satu kali.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `CachePolicyClassifier` yang mengizinkan caching hanya untuk data referensi (`PRODUCT_PARAM`, `HOLIDAY_CALENDAR`) dan menolak saldo/hold/jurnal.

---

## Ringkasan dan Referensi resmi

- **Cache-aside + TTL + invalidation** mempercepat pembacaan data referensi tanpa mengorbankan konsistensi jangka panjang.
- **Single-flight** melindungi sumber data dari stampede, sementara **larangan cache pada saldo** menjaga integritas keuangan.
- Referensi resmi:
  - [Spring Framework Reference: Cache Abstraction](https://docs.spring.io/spring-framework/reference/integration/cache.html)
  - [Spring Boot Reference: Caching](https://docs.spring.io/spring-boot/reference/io/caching.html)
  - [Caffeine Cache Wiki](https://github.com/ben-manes/caffeine/wiki)

---

## Checkpoint capstone

- [x] Cache data referensi TTL 5 menit dengan evict saat update, single-flight coalescing, dan larangan cache saldo/hold (`Cache-Control: no-store`) telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
