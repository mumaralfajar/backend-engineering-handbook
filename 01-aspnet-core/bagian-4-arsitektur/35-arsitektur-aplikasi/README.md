# Modul 35 — Arsitektur Aplikasi: Layered, Clean, Hexagonal & Vertical Slice

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 34 — File, Dokumen & Notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · **Target:** Membandingkan dan menerapkan [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) pada sistem Mini ERP PT Jati Rekaan Furnitama di ASP.NET Core.

---

## Masalah Layered Architecture Klasik

Pada solusi ASP.NET Core berlapis klasik (`UI -> BusinessLogic -> DataAccess`), layer bisnis bergantung langsung pada layer database (`DbContext` / Entity Framework Core). Akibatnya:
- Logika manufaktur (misalnya pemotongan stok bahan baku `RM-STL-01` untuk Work Order) tidak bisa diuji tanpa database.
- Format payload scanner gudang (`WH01|RM-STL-01|25`) bocor ke domain service.

```mermaid
flowchart LR
    SCAN["Adapter Scanner Gudang"] -- "ACL: WH01|RM-STL-01|25" --> UC["IssueMaterialUseCase (Domain Inti)"]
    HTTP["Minimal API Endpoint"] --> UC
    UC --> PORT["IStockLedgerPort (Port Abstrak)"]
    PORT -.-> ADAPTER["InMemoryStockLedgerAdapter / EF Core"]
```

---

## Clean, Hexagonal, Vertical Slice, & Solusi Multi-Project `.NET`

1. **[Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture) & Dependency Rule:** Project `Domain` berada di pusat tanpa referensi ke `Infrastructure` atau `Api`. `Application` hanya bergantung pada `Domain`, sedangkan `Infrastructure` mengimplementasikan port dari `Application`.
2. **[Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters):** Domain inti berinteraksi dengan dunia luar melalui port (`IStockLedgerPort`) dan [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) agar format protokol eksternal (barcode scanner, mesin timbang) tidak mencemari use case inti, selaras dengan prinsip [SOLID](../../../05-lampiran/glosarium.md#solid).
3. **[Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice):** Untuk fitur laporan atau master data sederhana, seluruh handler + validator + DTO dikelompokkan dalam satu folder fitur tanpa abstraksi berlapis yang berlebihan.
4. **Kapan Memakai yang Mana:** Catat keputusan arsitektur di [ADR](../../../05-lampiran/glosarium.md#adr). Gunakan Hexagonal/Clean untuk modul transaksi inti (`Inventory`, `Production`), dan Vertical Slice untuk query pelaporan sederhana.

> [!IMPORTANT]
> **Di production:** Tegakkan aturan referensi antar-project di file `.csproj` (misalnya `Domain.csproj` tidak boleh memiliki `<ProjectReference>` ke `Infrastructure.csproj`). Compiler .NET dan MSBuild **hanya** menolak *circular reference* secara bawaan—bukan pelanggaran arah dependensi Clean Architecture. Untuk menegakkan arah arsitektur secara otomatis, gunakan architecture test (seperti NetArchTest/ArchUnitNET), Roslyn analyzer, atau target validasi MSBuild khusus di CI.

> [!WARNING]
> **Jebakan:** Membuat repository generik `IRepository<T>` yang membungkus `DbContext` secara naif di Clean Architecture sering membuat fitur EF Core seperti projection `Select` dan `AsNoTracking` hilang tanpa manfaat nyata. Definisikan port yang spesifik terhadap kebutuhan use case bisnis (`IStockLedgerPort`).

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpArch.slnx](kode/ErpArch.slnx) mengimplementasikan:
- [ErpArchDomain.cs](kode/src/Belajar.ArchApi/ErpArchDomain.cs): Port `IStockLedgerPort`, adapter `InMemoryStockLedgerAdapter`, `BarcodeScannerAclAdapter` (`WH01|RM-STL-01|25`), dan `IssueMaterialUseCase`.
- [Program.cs](kode/src/Belajar.ArchApi/Program.cs): Minimal API `POST /api/v1/arch/scanner/issue` yang mengembalikan `Results.Problem(..., statusCode: 422)` jika stok gudang tidak mencukupi.
- [ArchIntegrationTests.cs](kode/tests/Belajar.ArchApi.Tests/ArchIntegrationTests.cs): Unit test murni tanpa server HTTP dan integration test via `WebApplicationFactory<Program>`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), pola pemisahan port/adapter dan aturan referensi antar-project ini menjadi fondasi Milestone M3 saat menyusun project per bounded context.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run .\<NamaFile>.cs`:

1. **Latihan 1 — Hexagonal Material Issue:** Implementasikan `IssueMaterialUseCase` dengan fake `IStockLedgerPort` tanpa ASP.NET Core. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Barcode ACL Parser:** Parse string scanner `WH01|RM-STL-01|25` menjadi command tervalidasi dan tolak format rusak. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Project Reference Rule Checker:** Buat pemeriksa aturan referensi antar-project (`Domain` dilarang mereferensikan `Infrastructure` atau `Api`). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Vertical Slice PO Handler:** Gabungkan request, validasi, dan handler pembuatan Purchase Order dalam satu vertical slice mandiri. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pola Hexagonal, Vertical Slice, dan aturan referensi project siap diterapkan pada [Capstone Mini ERP Manufaktur M3](../../capstone-erp-manufaktur/README.md).

---

← [34 · File, Dokumen & Notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design](../36-domain-driven-design/README.md) →
