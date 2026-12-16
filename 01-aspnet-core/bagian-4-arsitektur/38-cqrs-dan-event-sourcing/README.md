# Modul 38 — CQRS & Event Sourcing di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 37 — Modular Monolith](../37-modular-monolith/README.md) · **Target:** Memisahkan jalur command dan query ([CQRS](../../../05-lampiran/glosarium.md#cqrs)) untuk [Read Model](../../../05-lampiran/glosarium.md#read-model) dashboard PPIC PT Karya Logam tanpa dependency berbayar, serta memahami [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing) dan [Snapshot](../../../05-lampiran/glosarium.md#snapshot).

---

## Command vs Query & Handler Sendiri (Catatan Lisensi MediatR)

Pada sistem ERP manufaktur, proses penerimaan barang (`ReceiveGoodsCommand`) mengubah tabel stok dengan kunci transaksi ketat, sedangkan dashboard PPIC membutuhkan ringkasan cepat per SKU (stok tersedia, total penerimaan hari ini, status reorder).

[CQRS](../../../05-lampiran/glosarium.md#cqrs) memisahkan handler penulisan dan pembacaan secara eksplisit. Di ekosistem .NET, banyak tutorial lama memakai MediatR, namun sejak **MediatR v13+** lisensinya berubah menjadi berbayar/komersial untuk skala tertentu. Padahal untuk kebutuhan CQRS, kita cukup mendefinisikan interface sederhana `ICommandHandler<TCommand, TResult>` dan `IQueryHandler<TQuery, TResult>` yang langsung di-register ke DI container bawaan ASP.NET Core—nol biaya lisensi dan mudah di-debug!

```mermaid
flowchart LR
    CMD["POST /goods-receipt"] --> CH["ReceiveGoodsCommandHandler"]
    CH -- "GoodsReceivedEvent" --> PROJ["PpicDashboardProjector"]
    PROJ --> RM["Read Model: PpicDashboardView"]
    QRY["GET /dashboard/ppic"] --> QH["GetPpicDashboardQueryHandler"]
    QH --> RM
```

---

## Event Sourcing, Snapshot, & Kapan TIDAK Memakainya

- **[Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing):** Alih-alih menimpa kolom `OnHand`, setiap mutasi disimpan sebagai append-only stream event (`StockInitialized`, `GoodsReceived`, `MaterialIssued`). Saldo saat ini diperoleh lewat replay event atau dimulai dari [Snapshot](../../../05-lampiran/glosarium.md#snapshot) versi terakhir.
- **Kapan TIDAK Memakainya:** Jangan memaksakan Event Sourcing penuh untuk master data CRUD atau seluruh modul ERP jika tabel relasional + audit log sudah cukup. Di PT Karya Logam, tabel stok relasional menjadi [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth), sedangkan read model dashboard PPIC diperbarui lewat [Domain Event](../../../05-lampiran/glosarium.md#domain-event) (CQRS ringan).

> [!IMPORTANT]
> **Di production:** Jika proyeksi read model dijalankan secara asinkron (misalnya lewat message broker), terimalah sifat [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency): dashboard mungkin tertinggal beberapa puluh milidetik setelah transaksi write selesai.

> [!WARNING]
> **Jebakan:** Menggunakan Event Sourcing tanpa mekanisme snapshot pada SKU yang mengalami puluhan ribu mutasi per bulan akan membuat waktu replay melambat drastis saat membaca state aggregate.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpCqrs.slnx](kode/ErpCqrs.slnx) mengimplementasikan:
- [ErpCqrsPipeline.cs](kode/src/Belajar.CqrsApi/ErpCqrsPipeline.cs): Interface custom `ICommandHandler<TCommand, TResult>` dan `IQueryHandler<TQuery, TResult>`, `ReceiveGoodsCommandHandler`, `PpicDashboardProjector`, serta `GetPpicDashboardQueryHandler`.
- [Program.cs](kode/src/Belajar.CqrsApi/Program.cs): Endpoint `POST /api/v1/cqrs/goods-receipt` dan `GET /api/v1/cqrs/dashboard/ppic`.
- [CqrsIntegrationTests.cs](kode/tests/Belajar.CqrsApi.Tests/CqrsIntegrationTests.cs): Uji penerimaan barang memproyeksikan read model dashboard PPIC secara akurat.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola di modul ini mewujudkan `M3-F03`: dashboard PPIC dan manajer memakai read model terpisah (CQRS) yang diperbarui dari domain event.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Custom CQRS Dispatcher:** Bangun `ICommandHandler` dan `IQueryHandler` tanpa library pihak ketiga untuk memisahkan command dan query stok. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — PPIC Read Model Projector:** Proyeksikan event `GoodsReceived` dan `MaterialIssued` ke ringkasan dashboard PPIC (total masuk, total keluar, stok akhir). (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Stock Event Store Replay:** Simpan mutasi ke append-only event list dan hitung saldo akhir dengan replay berurutan. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Inventory Snapshot Rehydrator:** Mulai replay dari snapshot versi terbaru sehingga event lama tidak perlu diputar ulang. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [ ] Pola CQRS dengan handler sendiri dan proyeksi read model PPIC siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [37 · Modular Monolith](../37-modular-monolith/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [39 · Microservices](../39-microservices/README.md) →
