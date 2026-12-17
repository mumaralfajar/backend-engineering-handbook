# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Estimasi:** ±6 jam · **Prasyarat:** Modul 23 & 24 (EF Core, migration, relasi, dan performa)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan transaksi implicit pada `SaveChangesAsync()` dari transaksi explicit memakai `BeginTransactionAsync()` untuk menjaga [ACID](../../../05-lampiran/glosarium.md#acid) lintas operasi.
2. Memilih [Isolation level](../../../05-lampiran/glosarium.md#isolation-level) di SQL Server (termasuk `READ COMMITTED SNAPSHOT`) sesuai profil baca-tulis tanpa menahan reader.
3. Menerapkan [Optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) dengan [Concurrency token](../../../05-lampiran/glosarium.md#concurrency-token) (`rowversion` / `[ConcurrencyCheck]`) dan [Pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) (`UPDLOCK`).
4. Mencegah [Deadlock](../../../05-lampiran/glosarium.md#deadlock) melalui urutan penguncian deterministik serta menerapkan transient retry (`EnableRetryOnFailure`).
5. Melindungi endpoint mutasi stok dan transfer gudang menggunakan [Idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) dan mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) bila terjadi bentrokan.

---

## Konsep

### 1. Transaksi Implicit vs Explicit & Isolation Level

Setiap panggilan `SaveChangesAsync()` di EF Core otomatis dibungkus transaksi implicit tunggal. Namun jika Anda perlu menjalankan dua langkah atau menggabungkan SQL mentah dan EF Core dalam satu unit kerja atomik, gunakan `await using var tx = await db.Database.BeginTransactionAsync()`.

Pada SQL Server, mode default `READ COMMITTED` memakai shared lock sehingga reader dapat tertahan oleh writer. Mengaktifkan `READ_COMMITTED_SNAPSHOT ON` membuat reader membaca snapshot baris terakhir yang sudah di-commit tanpa memblokir writer.

### 2. Optimistic vs Pessimistic Concurrency & Anti-Deadlock

```mermaid
flowchart LR
    A["Request Mutasi"] --> B{"Cek Idempotency-Key"}
    B -->|"Sudah Ada + Payload Sama"| C["Kembalikan Hasil Pertama (200/201)"]
    B -->|"Sudah Ada + Payload Beda"| D["409 Conflict (ProblemDetails)"]
    B -->|"Belum Ada"| E["BeginTransactionAsync + Cek Version/Lock"]
    E -->|"Version Cocok"| F["Commit & Simpan IdempotencyRecord"]
    E -->|"Version Berubah"| G["Rollback + 409 Concurrency Conflict"]
```

- **Optimistic locking:** Menambahkan `[ConcurrencyCheck]` pada kolom versi atau `byte[] RowVersion` (`IsRowVersion()`). Saat dua operator mengubah stok bersamaan, `SaveChangesAsync()` melempar `DbUpdateConcurrencyException` pada pembaruan kedua.
- **Pessimistic locking:** Ketika kontensi sangat tinggi (misalnya pemotongan stok bahan baku rebutan), gunakan hint SQL Server `WITH (UPDLOCK, ROWLOCK)`. Perlu diingat, `ROWLOCK` adalah **hint** dan bukan jaminan granularitas kunci; di bawah tekanan memori atau jumlah kunci besar, SQL Server tetap dapat melakukan *lock escalation* menjadi page/table lock.
- **Anti-deadlock:** Jika memindahkan stok dari gudang A ke gudang B sekaligus B ke A, selalu kunci berdasarkan urutan ID terkecil terlebih dahulu (`string.CompareOrdinal(fromId, toId) <= 0`).

> [!IMPORTANT]
> **Di production:** Aktifkan `EnableRetryOnFailure()` pada `UseSqlServer(...)` hanya untuk error transient; apabila Anda memakai `BeginTransactionAsync()` manual, bungkus transaksi tersebut di dalam `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`.

> [!WARNING]
> **Jebakan:** Menyimpan [Idempotency key](../../../05-lampiran/glosarium.md#idempotency-key) di memory aplikasi (`ConcurrentDictionary`) akan hilang saat container restart dan tidak sinkron di banyak replika; simpanlah di tabel database yang sama dalam satu transaksi atomik.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi Minimal API `Belajar.TransaksiApi` dengan `InventoryDbContext`, `StockMutationService`, endpoint `/api/v1/stock/reserve` dan `/api/v1/stock/transfer`, serta test integrasi xUnit memakai SQLite lokal agar dapat diuji mandiri tanpa container tambahan.

```powershell
cd kode
dotnet test .\ErpTransaksi.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```

---

## Di dunia nyata

Pada **Mini ERP Manufaktur (PT Jati Rekaan Furnitama)**, gudang Jepara dan gudang distribusi Surabaya kerap memotong stok kayu jati pada detik yang sama atau memindahkan stok antargudang. Tanpa concurrency token, stok bisa bernilai negatif atau tertimpa diam-diam; tanpa idempotency key, retry jaringan dari handheld scanner membuat mutasi tercatat dua kali.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan validator optimistic concurrency token yang menolak pembaruan jika versi tidak cocok.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun guard idempotency berbasis hash payload untuk membedakan replay aman vs payload conflict (`409`).
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang helper pengurutan lock (`OrderLockIds`) agar transfer antargudang bebas deadlock.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan kalkulator jeda exponential backoff untuk retry error transient SQL Server.

---

## Ringkasan dan Referensi resmi

- [EF Core Docs: Saving Data & Transactions](https://learn.microsoft.com/en-us/ef/core/saving/transactions)
- [EF Core Docs: Handling Concurrency Conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency)
- [Microsoft Docs: Table Hints (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table?view=sql-server-ver17)

---

## Checkpoint capstone

- [x] Transaksi atomik, concurrency token, lock ordering anti-deadlock, serta `Idempotency-Key` siap diterapkan pada modul persediaan [Capstone Mini ERP Manufaktur Milestone M1](../../capstone-erp-manufaktur/README.md).

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
