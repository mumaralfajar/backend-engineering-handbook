# Modul 37 — Modular Monolith di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 36 — Domain-Driven Design](../36-domain-driven-design/README.md) · **Target:** Membangun [Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) PT Karya Logam dengan pemisahan kontrak publik vs `internal`, isolasi schema database per [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context), komunikasi berbasis [Domain Event](../../../05-lampiran/glosarium.md#domain-event), dan pencegahan [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency).

---

## Dari Monolith Terbuka ke Modular Monolith

Pada [Monolith](../../../05-lampiran/glosarium.md#monolith) biasa, modul `Sales` sering mengimpor langsung `InventoryDbContext` atau entity internal `Inventory` sehingga satu perubahan kolom stok merusak fitur penjualan. Di .NET, [Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) memisahkan setiap bounded context ke project atau namespace modul tersendiri:
- **Project `Modules.<Nama>.Contracts`:** Berisi interface layanan publik, DTO kontrak, dan definisi integration/domain event.
- **Project `Modules.<Nama>`:** Berisi implementasi, entity, dan `DbContext` dengan modifier `internal sealed` agar tidak bisa diakses modul lain.
- **Isolasi Schema Database:** Satu database SQL Server/PostgreSQL, tetapi dipisah per schema (`purchasing`, `inventory`, `production`, `sales`). Dilarang membuat foreign key atau SQL `JOIN` lintas schema!

```mermaid
flowchart LR
    SAL["Modul: Sales"] --> API["Inventory.Contracts.IInventoryModuleApi"]
    API --> INT["Inventory.Internal.InventoryStockStore (internal)"]
    SAL -. "DILARANG akses langsung" .-> INT
    SAL -- "SalesOrderConfirmedEvent" --> BUS["InProcessEventBus"]
    BUS --> PROD["Modul: Production"]
```

---

## Komunikasi Antarmodul & Architecture Test

1. **Sinkron lewat Kontrak Publik:** Modul `Sales` memanggil `IInventoryModuleApi.ReserveStock(...)`, bukan `InventoryStockStore`.
2. **Asinkron/Longgar lewat In-Process Event:** Ketika Sales Order dikonfirmasi, `InProcessEventBus` mengirim `SalesOrderConfirmedEvent` ke modul `Production` untuk menyiapkan Work Order tanpa menciptakan [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency).
3. **Architecture Test Otomatis (NetArchTest / Reflection Guard):** Jalankan test otomatis di CI yang memastikan tidak ada tipe di luar namespace `*.Internal` yang mereferensikan tipe `*.Internal`.

> [!IMPORTANT]
> **Di production:** Gunakan modifier akses `internal` di C# pada class implementasi dan `DbContext` modul (hanya proyek test modul tersebut yang diberi `InternalsVisibleTo`), serta tambahkan NetArchTest/guard test di suite CI.

> [!WARNING]
> **Jebakan:** Melakukan SQL `JOIN` antara `sales.sales_orders` dan `inventory.stock_balances` memang terasa cepat hari ini, tetapi langsung mengunci kedua modul sehingga `Inventory` mustahil diekstrak menjadi service terpisah di Milestone M3.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpModulith.slnx](kode/ErpModulith.slnx) mengimplementasikan:
- [ErpModules.cs](kode/src/Belajar.ModulithApi/ErpModules.cs): Pemisahan `ErpModules.Inventory.Contracts.IInventoryModuleApi`, `internal sealed class InventoryStockStore` di `ErpModules.Inventory.Internal`, `ErpModules.Sales.SalesOrderModuleService`, `InProcessEventBus`, dan `ModuleBoundaryGuard`.
- [Program.cs](kode/src/Belajar.ModulithApi/Program.cs): Endpoint `POST /api/v1/modulith/sales-orders/confirm` dan `GET /api/v1/modulith/verify-boundaries`.
- [ModulithIntegrationTests.cs](kode/tests/Belajar.ModulithApi.Tests/ModulithIntegrationTests.cs): Uji architecture test 0 pelanggaran batas internal + alur konfirmasi SO memicu event ke Production.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola di modul ini menjadi dasar `M3-F01`: kode disusun menjadi modular monolith per bounded context dengan schema database terpisah dan architecture test batas modul.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Internal Boundary Checker:** Periksa daftar tipe dependensi dan tolak jika modul luar mereferensikan namespace `*.Internal`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — In-Process Domain Event Bus:** Bangun event bus sederhana untuk menerbitkan `SalesOrderConfirmed` ke handler modul `Production`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Schema Isolation Rule:** Validasi konfigurasi query/FK agar tidak ada referensi lintas schema (`sales` -> `inventory`). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Module Cycle Detector:** Implementasikan DFS cycle detection pada graf dependensi antar-modul agar tetap asiklik. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [ ] Batas modul publik vs `internal`, isolasi schema, dan architecture test siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [36 · Domain-Driven Design](../36-domain-driven-design/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [38 · CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md) →
