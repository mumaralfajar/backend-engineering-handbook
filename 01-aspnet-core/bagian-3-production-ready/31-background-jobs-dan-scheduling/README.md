# Modul 31 · Background jobs & scheduling

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 23–25 (EF Core, performa, transaksi)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membangun worker latar belakang memakai `BackgroundService` (`IHostedService`), `PeriodicTimer`, dan `Channel<T>` ([queue](../../../05-lampiran/glosarium.md#queue) in-process).
2. Mengenal Hangfire dan Quartz.NET untuk [background job](../../../05-lampiran/glosarium.md#background-job) persisten berbasis [cron expression](../../../05-lampiran/glosarium.md#cron-expression) serta distributed lock agar dua instance tidak menjalankan job yang sama bersamaan.
3. Menerapkan [retry](../../../05-lampiran/glosarium.md#retry) dengan [backoff](../../../05-lampiran/glosarium.md#backoff), penampungan [DLQ](../../../05-lampiran/glosarium.md#dlq), dan [graceful shutdown](../../../05-lampiran/glosarium.md#graceful-shutdown) via `CancellationToken`.
4. Mengimplementasikan job malam MRP (`BR-22`), job reorder point (`BR-18`), dan pelepasan stock reservation kedaluwarsa 14 hari (`BR-16`, `M2-F06`).

---

## Konsep

### 1. `BackgroundService`, `PeriodicTimer`, `Channel<T>` & Distributed Lock

```mermaid
flowchart LR
    CRON["Trigger MRP (01:00 WIB / Manual)"] --> LOCK{"Distributed Lock Tersedia?"}
    LOCK -->|"Dipegang instance lain"| E409["409 Conflict / Lewati Eksekusi"]
    LOCK -->|"Berhasil akuisisi"| MRP["Hitung Net Requirement BR-22"]
    MRP --> RES["Lepas Reservation > 14 Hari BR-16"]
    RES --> REL["Lepas Lock"]
```

- **`BackgroundService` + `PeriodicTimer`:** di .NET 10, `PeriodicTimer` menggantikan `Task.Delay` dalam loop karena tidak memicu alokasi timer berulang dan menghormati `CancellationToken` saat graceful shutdown.
- **Hangfire / Quartz.NET + Distributed Lock:** saat ERP berjalan di 2 instance container, job MRP pukul 01:00 WIB dan job pelepasan reservation wajib dilindungi distributed lock (Redis atau tabel SQL Server) agar tidak menghasilkan saran PR/WO ganda.

### 2. Logika MRP (`BR-22`), Reorder Point (`BR-18`) & Reservation (`BR-16`)

- **MRP (`BR-22`):** menghitung `NetRequirement = max(0, SafetyStock - (OnHand + ScheduledReceipts - GrossRequirement))`, lalu membulatkan ke atas ke kelipatan `OrderMultiple` (minimal `MinOrderQuantity`). Untuk skenario resmi `KM-01` (kebutuhan 200, on-hand 30, WO terbuka 50, safety stock 20), hasilnya tepat **140 unit** planned WO; dan untuk papan jati (`3,85` m3 kebutuhan, on-hand `2,0`, PO terbuka `0,5`, safety stock `1,0`), hasilnya **2,5 m3** planned PR.
- **Stock reservation (`BR-16`):** reservation SO yang belum dikirim setelah 14 hari otomatis dilepas oleh job harian.

> [!IMPORTANT]
> **Di production:** Gunakan Hangfire (dengan SQL Server storage) atau Quartz.NET + distributed lock Redis, teruskan `CancellationToken` ke seluruh operasi database, dan simpan hasil saran MRP sebagai `PlannedOrder` tanpa pernah membuat PR/WO otomatis.

> [!WARNING]
> **Jebakan:** Menggunakan `BackgroundService` dengan `Scoped` service (`ErpDbContext`) tanpa membuat `IServiceScopeFactory.CreateScope()` akan memicu error runtime karena `BackgroundService` berumur Singleton.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpJobs.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `ErpMrpJobService`: distributed lock lease berbasis `TimeProvider` (`409` saat dipegang instance lain), perhitungan MRP `BR-22` (menghasilkan `140` unit planned WO `KM-01` dan `2.5` m3 planned PR `JATI-PAPAN`), serta job pelepasan reservation > 14 hari (`BR-16`).
- `Program.cs`: `POST /api/v1/jobs/mrp/run` dan `POST /api/v1/jobs/reservations/sweep` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`) saat lock sedang aktif.
- `JobsIntegrationTests`: menguji perhitungan eksak `BR-22` (`140` unit & `2.5` m3), penolakan `409` saat lock dipegang instance lain, dan pelepasan reservation kedaluwarsa 14 hari.

```powershell
dotnet test kode\ErpJobs.slnx
```

---

## Konvensi & best practice production

- **Buat job idempoten:** sebelum menulis saran MRP baru, hapus `PlannedOrder` lama yang belum dikonfirmasi agar rerun aman.
- **Hitung ulang dari `LowLevelCode` terendah:** barang jadi dulu (`KM-01`), baru bahan baku (`JATI-PAPAN`).
- **Pantau durasi dan status job:** catat jumlah baris diproses dan kegagalan ke DLQ.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menjalankan job harian tanpa distributed lock di multi-instance | Saran PR/WO dan pelepasan stok berjalan ganda | Wajibkan distributed lock sebelum eksekusi |
| Menelan `OperationCanceledException` tanpa berhenti saat shutdown | Aplikasi hang saat container dihentikan | Propagasikan `CancellationToken` dan hentikan loop dengan bersih |
| Menghitung item MRP yang sama di luar urutan `LowLevelCode` | Kebutuhan bahan baku terhitung kurang atau ganda | Proses berurutan dari level 0 ke bawah |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, setiap pukul 01:00 WIB job MRP berjalan dengan distributed lock untuk menyusun saran `PlannedOrder` 8 minggu ke depan bagi PPIC, sekaligus membersihkan reservation SO yang menggantung lebih dari 14 hari agar stok kembali tersedia untuk pesanan baru.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `MrpNetRequirementCalc` untuk skenario `KM-01` (140 unit) dan papan jati (2,5 m3) sesuai `BR-22`.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `ReorderPointJob` (`BR-18`) yang hanya membuat saran PR untuk item non-MRP yang stoknya di bawah titik pesan ulang.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `DistributedJobLease` berbasis `TimeProvider` untuk mencegah dua instance menjalankan job bersamaan.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `ReservationExpirySweeper` yang melepas reservation berusia > 14 hari (`BR-16`).

---

## Ringkasan dan Referensi resmi

- **`BackgroundService` + `PeriodicTimer` + Hangfire/Quartz.NET** menangani tugas terjadwal dan antrean latar belakang di .NET 10.
- **Distributed lock + idempotency** memastikan job MRP (`BR-22`) dan reservation sweep (`BR-16`) aman di lingkungan multi-instance.
- Referensi resmi:
  - [Background tasks with hosted services in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/hosted-services)
  - [Hangfire Documentation](https://docs.hangfire.io/)

---

## Checkpoint capstone

- [x] Job MRP (`BR-22`: 140 unit & 2,5 m3), distributed lock anti-duplikasi instance, dan sweep reservation 14 hari (`BR-16`, `M2-F06`) telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [30 · Caching](../30-caching/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) →
