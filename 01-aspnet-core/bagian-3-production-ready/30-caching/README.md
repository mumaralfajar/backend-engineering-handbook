# Modul 30 · Caching

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 23–25 (EF Core, performa, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan `IMemoryCache`, `IDistributedCache` ([Redis](../../../05-lampiran/glosarium.md#redis)), `OutputCache`, dan **`HybridCache`** (.NET 9/10) untuk pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside).
2. Mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) serta memantau [cache hit/miss](../../../05-lampiran/glosarium.md#cache-hit-miss).
3. Menerapkan [cache invalidation](../../../05-lampiran/glosarium.md#cache-invalidation) berbasis tag (`RemoveByTagAsync`) saat master item berubah atau terjadi mutasi stok.
4. Menegakkan kebijakan [cache](../../../05-lampiran/glosarium.md#cache) ERP (`M2-F11`): cache daftar master item & ringkasan stok tersedia dengan TTL + tag invalidation, namun saldo validasi transaksi wajib dibaca langsung tanpa cache (`Cache-Control: no-store`).

---

## Konsep

### 1. `IMemoryCache`, `IDistributedCache` & `HybridCache` (.NET 9/10)

```mermaid
flowchart LR
    REQ["GET /api/v1/items/MM-160"] --> HC{"Ada di Cache & Belum TTL?"}
    HC -->|"Cache Hit"| RET["Kembalikan Item Master"]
    HC -->|"Cache Miss"| SF["Single-Flight Coalescing"]
    SF --> DB["Baca Storage Sekali"]
    DB --> PUT["Simpan + Tag (items:MM-160, TTL 5m)"]
    PUT --> RET
```

- **`HybridCache`:** diperkenalkan di .NET 9 dan matang di .NET 10 sebagai pengganti pola manual `IMemoryCache` + `IDistributedCache`. Fitur utamanya adalah penyimpanan dua lapis (L1 in-memory + L2 Redis), **stampede protection bawaan** (hanya satu eksekusi factory per key saat miss), dan **tag-based invalidation** (`RemoveByTagAsync`).
- **`OutputCache`:** cocok untuk respons HTTP publik yang identik antar-pengguna; tidak cocok untuk endpoint yang bergantung pada saldo atau hak akses spesifik tanpa vary-by yang ketat.

### 2. Kebijakan Caching di Mini ERP (`M2-F11`)

- **Master item & stok tersedia:** boleh di-cache (TTL 5 menit) dengan tag `item:{code}` dan `stock:{code}` yang langsung di-evict setiap kali harga item diperbarui atau GR/DO memutasi stok.
- **Validasi saldo saat mutasi keluar (`BR-11`):** tetap membaca stok langsung dari database dengan `RowVersion` / `UPDLOCK`, dan endpoint cek saldo transaksional wajib menyertakan `Cache-Control: no-store`.

> [!IMPORTANT]
> **Di production:** Daftarkan `builder.Services.AddHybridCache()` bersama `AddStackExchangeRedisCache(...)`, tentukan `Expiration` dan `LocalCacheExpiration` secara eksplisit, serta panggil `RemoveByTagAsync` tepat setelah `SaveChangesAsync()` berhasil.

> [!WARNING]
> **Jebakan:** Memvalidasi ketersediaan stok untuk pengeluaran barang (`BR-11`) menggunakan nilai yang ter-cache dapat menyebabkan stok minus saat dua permintaan keluar datang berdekatan sebelum invalidasi selesai.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpCaching.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `ErpCatalogCacheService`: cache item master bertipe `TimeProvider` (TTL 5 menit), proteksi stampede single-flight berbasis `Task<ItemCatalog>`, invalidasi berbasis tag (`EvictByTag`), serta pencatatan metrik hit/miss.
- `Program.cs`: `GET /api/v1/items/{code}`, `PUT /api/v1/items/{code}` (meng-evict tag item), serta `GET /api/v1/stock/{code}/live` dengan header `Cache-Control: no-store`.
- `CachingIntegrationTests`: menguji cache hit/miss + expiry via `TimeProvider`, single-flight coalescing di bawah panggilan konkuren, tag invalidation saat `PUT`, dan header `Cache-Control: no-store` pada stok live.

```powershell
dotnet test kode\ErpCaching.slnx
```

---

## Konvensi & best practice production

- **Gunakan tag terstruktur:** misalnya `item:{code}` atau `company:{code}` agar invalidasi kelompok cache berjalan konsisten.
- **Evict setelah commit database:** mencegah request lain mengisi ulang cache dengan data lama sebelum transaksi selesai.
- **Sertakan `Cache-Control: no-store` pada data transaksional live:** mencegah proxy atau browser menyimpan saldo usang.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Meng-cache stok untuk validasi transaksi keluar | Stok berisiko minus saat transaksi paralel | Baca langsung dari DB di dalam transaksi untuk validasi (`BR-11`) |
| Tidak membatasi concurrency saat cache miss massal | Lonjakan query ke SQL Server (cache stampede) | Gunakan `HybridCache` atau single-flight coalescing |
| Lupa meng-invalidate cache saat harga master item berubah | Invoice memakai harga lama selama sisa TTL | Panggil `EvictByTag` saat `PUT` item |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, katalog item seperti meja makan `MM-160` sering diakses oleh modul Sales dan Purchasing sehingga di-cache 5 menit dengan tag `item:MM-160`. Begitu Admin memperbarui harga satuan, tag di-evict seketika. Sebaliknya, pengecekan stok transaksional di gudang Jepara selalu membaca jalur live tanpa cache.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `MasterItemTtlCache` berbasis `TimeProvider` dengan TTL 5 menit.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `TagCacheInvalidator` yang mampu menghapus banyak key sekaligus berdasarkan satu tag.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `StampedeCoalescer` menggunakan `ConcurrentDictionary<string, Task<string>>` agar 10 pemanggil konkuren hanya memanggil loader 1 kali.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `StockCachePolicyGuard` yang mengizinkan caching untuk `MASTER_ITEM` dan `AVAILABLE_SUMMARY`, namun menolak `TRANSACTIONAL_STOCK_CHECK`.

---

## Ringkasan dan Referensi resmi

- **`HybridCache`** menyatukan L1/L2 cache, proteksi stampede, dan invalidasi berbasis tag di .NET 9/10.
- **Tag invalidation + `Cache-Control: no-store` pada jalur transaksional** menjaga keseimbangan kecepatan dan akurasi stok.
- Referensi resmi:
  - [HybridCache library in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
  - [Caching overview in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/overview)

---

## Checkpoint capstone

- [x] Cache master item TTL 5 menit, tag invalidation, single-flight coalescing, dan larangan cache pada validasi stok transaksional (`no-store`) telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
