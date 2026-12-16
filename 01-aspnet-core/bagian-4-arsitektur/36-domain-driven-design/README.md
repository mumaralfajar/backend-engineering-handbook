# Modul 36 — Domain-Driven Design (DDD) di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 35 — Arsitektur Aplikasi](../35-arsitektur-aplikasi/README.md) · **Target:** Menerapkan [DDD](../../../05-lampiran/glosarium.md#ddd) strategis dan taktis pada domain manufaktur PT Karya Logam: [Value Object](../../../05-lampiran/glosarium.md#value-object), [Aggregate](../../../05-lampiran/glosarium.md#aggregate), [Invariant](../../../05-lampiran/glosarium.md#invariant), [Domain Event](../../../05-lampiran/glosarium.md#domain-event), dan [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context).

---

## Strategic DDD: Ubiquitous Language & Bounded Context ERP

Di sistem manufaktur PT Karya Logam, istilah **"Item"** di konteks `Purchasing` berarti barang yang dibeli dari supplier (punya harga beli & MOQ), sedangkan di `Inventory` berarti unit fisik dengan lokasi rak dan stok tersedia, dan di `Production` berarti komponen BOM (*Bill of Materials*). Memaksa satu class `Item` raksasa melahirkan [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model) yang rapuh.

```mermaid
flowchart LR
    PUR["Context: Purchasing (PurchaseOrder)"] -- "GoodsReceivedEvent" --> INV["Context: Inventory (StockBalance)"]
    SAL["Context: Sales (SalesOrder)"] -- "ReserveStockCommand" --> INV
    INV -- "StockBelowReorderEvent" --> PROD["Context: Production (WorkOrder)"]
```

Pemetaan hubungan antar-konteks ini dituangkan dalam [Context Map](../../../05-lampiran/glosarium.md#context-map) dengan [Ubiquitous Language](../../../05-lampiran/glosarium.md#ubiquitous-language) yang konsisten di kode dan diskusi bisnis.

---

## Tactical DDD & Pemetaan di EF Core

1. **[Value Object](../../../05-lampiran/glosarium.md#value-object):** Tidak memiliki identitas unik, bersifat immutable, dan memvalidasi dirinya sendiri saat konstruksi—misalnya `Money`, `Quantity` (non-negatif), dan `Npwp` (16 digit angka sesuai ketentuan pajak). Di EF Core 10, Value Object tunggal dipetakan memakai `HasConversion(...)` (`ValueConverter`), sedangkan Value Object komposit (`Money`: `Amount` + `Currency`) dipetakan memakai `ComplexProperty(...)` atau `OwnsOne(...)`.
2. **[Entity](../../../05-lampiran/glosarium.md#entity) & [Aggregate](../../../05-lampiran/glosarium.md#aggregate):** `StockBalanceAggregate` dan `PurchaseOrderAggregate` memiliki identitas unik dan menjaga seluruh [Invariant](../../../05-lampiran/glosarium.md#invariant) bisnis di dalam method `Reserve()`, `Release()`, `AddLine()`, dan `Approve()`. Tidak ada setter publik untuk `OnHand` atau `Status`.
3. **[Domain Event](../../../05-lampiran/glosarium.md#domain-event):** Mutasi penting (seperti `StockReservedEvent`) dikumpulkan di aggregate lalu di-publish setelah transaksi berhasil.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengekspos `public set` pada `StockBalance.OnHand` atau `PurchaseOrder.Lines` sebagai `List<T>` yang bisa diubah bebas dari luar. Gunakan `IReadOnlyCollection<T>` dengan field privat `_lines` dan ubah state hanya melalui method domain (`AddLine`, `Approve`).

> [!WARNING]
> **Jebakan:** Menyimpan logika validasi `Quantity > 0` dan `Available >= Quantity` hanya di endpoint Minimal API atau FluentValidation membuat pemanggil internal (seperti background job atau consumer event) bisa melewati aturan dan membuat stok menjadi negatif.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpDdd.slnx](kode/ErpDdd.slnx) mengimplementasikan:
- [ErpDddModel.cs](kode/src/Belajar.DddApi/ErpDddModel.cs): Value Object `Money`, `Quantity`, `Npwp` (16 digit), `StockBalanceAggregate` (`Reserve`, `Release`), dan `PurchaseOrderAggregate` (`AddLine`, `Approve` yang menolak PO tanpa baris).
- [Program.cs](kode/src/Belajar.DddApi/Program.cs): Endpoint `POST /api/v1/ddd/stock/{sku}/reserve` dan `POST /api/v1/ddd/po/approve`.
- [DddIntegrationTests.cs](kode/tests/Belajar.DddApi.Tests/DddIntegrationTests.cs): Uji Value Object, invariant aggregate, serta endpoint HTTP `200`/`422`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola di modul ini menjadi dasar Milestone M3 (`M3-F02`): `PurchaseOrder`, `StockBalance`, `WorkOrder`, dan `SalesOrder` menjaga invariant masing-masing menggunakan Value Object `Money`, `Quantity`, dan `Npwp`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Value Object NPWP 16 Digit:** Buat `Npwp` immutable yang menerima format `16` digit angka (atau menghapus tanda baca `-`/`.`) dan menolak panjang yang salah. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Value Object Quantity & Money:** Implementasikan operasi aritmatika `Add`/`Subtract` yang menolak nilai negatif dan perbedaan mata uang. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Invariant StockBalanceAggregate:** Buat `Reserve()` dan `Release()` yang menjamin `Reserved <= OnHand` dan menerbitkan `StockReservedEvent`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Invariant PurchaseOrderAggregate:** Tolak `Approve()` apabila PO belum memiliki minimal 1 baris item atau statusnya bukan `DRAFT`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [ ] Value Object (`Money`, `Quantity`, `Npwp`) dan Aggregate Root (`StockBalance`, `PurchaseOrder`) siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [35 · Arsitektur Aplikasi](../35-arsitektur-aplikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [37 · Modular Monolith](../37-modular-monolith/README.md) →
