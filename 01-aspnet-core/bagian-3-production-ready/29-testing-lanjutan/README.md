# Modul 29 · Testing lanjutan

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 25 (Transaksi, concurrency & idempotency)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang piramida pengujian .NET 10: unit test domain cepat, integration test `WebApplicationFactory<Program>`, dan [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) (SQL Server & Redis).
2. Menguji logika berbasis waktu secara deterministik memakai `TimeProvider` serta membangun fixture uji dengan pola Test Data Builder.
3. Menerapkan [contract test](../../../05-lampiran/glosarium.md#contract-test) untuk integrasi eksternal (seperti webhook ekspedisi DO) dan architecture test (`NetArchTest` / refleksi) agar endpoint tidak mengakses `DbContext` modul lain secara langsung (`M2-F12`).
4. Mengukur efektivitas asersi test memakai [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) (Stryker.NET) pada aturan bisnis ERP seperti moving average (`BR-13`) dan PPN DPP nilai lain (`BR-24`).

---

## Konsep

### 1. `WebApplicationFactory`, Testcontainers & `TimeProvider`

```mermaid
flowchart TB
    U["Unit Test Domain (BR-13 Moving Avg, BR-24 PPN)"] --> WAF["WebApplicationFactory<Program> + TimeProvider"]
    WAF --> TC["Testcontainers (SQL Server, Redis)"]
    TC --> ARCH["Architecture Test (Batas Modul) & Contract Test"]
```

- **`WebApplicationFactory<Program>`:** mem-boot seluruh pipeline ASP.NET Core secara in-memory sehingga routing, model binding, validasi, dan `ProblemDetails` teruji nyata tanpa server eksternal.
- **Testcontainers for .NET:** di CI lokal atau pipeline penuh, `Testcontainers.MsSql` dan `Testcontainers.Redis` menjalankan SQL Server serta Redis sungguhan agar locking (`UPDLOCK`/`RowVersion`) teruji akurat.
- **`TimeProvider`:** menggantikan `DateTimeOffset.UtcNow` di service sehingga kedaluwarsa reservation 14 hari (`BR-16`) atau jatuh tempo invoice 30 hari (`BR-23`) dapat diuji dalam milidetik.

### 2. Contract Testing, Architecture Test & Stryker.NET

- **Contract test:** memastikan payload JSON dari simulator ekspedisi DO memuat field wajib (`trackingNo`, `deliveryOrderNo`, `status`, `deliveredAtUtc`) sebelum rilis.
- **Architecture test:** memakai `NetArchTest.Rules` atau refleksi tipe untuk gagal otomatis bila controller/endpoint modul Sales mereferensikan `InventoryDbContext` secara langsung.
- **Stryker.NET (mutation testing):** mengubah operator seperti `<=` menjadi `<` atau `+` menjadi `-` pada `BR-13`/`BR-24` guna memastikan test suite menangkap mutasi.

> [!IMPORTANT]
> **Di production:** Jalankan unit test, architecture test, dan `WebApplicationFactory` di setiap pull request, jalankan suite Testcontainers SQL Server pada pipeline integrasi, serta jadwalkan Stryker.NET untuk paket domain inti (`Domain`/`Services`).

> [!WARNING]
> **Jebakan:** Menggunakan EF Core `InMemory` provider untuk menguji query transaksi dan concurrency sering memberikan hasil palsu positif karena `InMemory` tidak menegakkan constraint unik maupun isolation level SQL Server.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpTesting.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `ErpPricingService`: kalkulator PPN DPP nilai lain 11/12 (`BR-24`: 10 meja × Rp1.500.000 diskon 5% -> DPP Rp13.062.500, PPN Rp1.567.500) dan kalkulator moving average (`BR-13`).
- `CourierContractVerifier`: pemverifikasi skema kontrak webhook ekspedisi DO.
- `Program.cs`: endpoint `POST /api/v1/tax/calculate` dan `POST /api/v1/inventory/moving-average` dengan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) untuk input tidak valid.
- `TestingLanjutanTests`: menguji `WebApplicationFactory<Program>` untuk `BR-24` dan `BR-13`, determinisme `TimeProvider`, contract test ekspedisi, serta architecture test berbasis refleksi yang memastikan `Program` tidak memegang dependensi `ForbiddenInventoryDbContext`.

```powershell
dotnet test kode\ErpTesting.slnx
```

---

## Konvensi & best practice production

- **Beri kode `BR-xx` pada nama test:** misalnya `BR13_MovingAverage_RecalculatesOnReceipt` dan `BR24_PpnDppNilaiLain_SesuaiContoh`.
- **Gunakan Test Data Builder:** jaga fixture tetap ringkas dengan nilai default valid.
- **Uji batas pembulatan (`MidpointRounding.AwayFromZero`):** pastikan selisih pembulatan per baris vs per total tidak meleset.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `Task.Delay` di test untuk menguji expiry | Suite test lambat dan flaky | Suntikkan `TimeProvider` di seluruh service berwaktu |
| Mengizinkan endpoint Sales mengakses `InventoryDbContext` langsung | Batas bounded context runtuh | Terapkan architecture test di CI |
| Hanya mengecek `StatusCode == 200` tanpa memverifikasi angka hasil | Mutasi rumus PPN/moving average lolos | Asersi nilai persis (`13_062_500m`, `1_567_500m`) dan jalankan Stryker.NET |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, setiap perubahan rumus PPN (`BR-24`) atau moving average gudang (`BR-13`) langsung diverifikasi dengan angka skenario resmi dalam test otomatis, sementara contract test menjaga integrasi status pengiriman DO dengan mitra ekspedisi tetap kompatibel.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `PpnDppCalculator` (`BR-24`) memakai `MidpointRounding.AwayFromZero` untuk 10 meja makan MM-160.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `MovingAverageBuilder` untuk menguji skenario penerimaan & pengeluaran papan jati (`BR-13`).
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `CourierContractCheck` untuk memvalidasi kelengkapan field payload webhook ekspedisi.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `ModuleBoundaryRule` berbasis refleksi C# yang menolak kelas endpoint yang menyimpan field bertipe `DbContext` modul lain.

---

## Ringkasan dan Referensi resmi

- **`WebApplicationFactory<Program>` + Testcontainers + `TimeProvider`** membuat pengujian integrasi cepat, realistis, dan deterministik.
- **Contract test, architecture test, dan Stryker.NET** menjaga batas modul serta ketajaman asersi aturan bisnis.
- Referensi resmi:
  - [Integration tests in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)
  - [Testcontainers for .NET](https://dotnet.testcontainers.org/)
  - [Stryker.NET Mutation Testing](https://stryker-mutator.io/docs/stryker-net/introduction/)

---

## Checkpoint capstone

- [x] Test suite `WebApplicationFactory`, `TimeProvider`, contract test ekspedisi, architecture test batas modul, serta `BR-13`/`BR-24` telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
