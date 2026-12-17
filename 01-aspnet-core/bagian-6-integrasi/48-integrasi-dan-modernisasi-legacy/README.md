# Modul 48 — Integrasi & Modernisasi Legacy di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 47 — Integrasi Layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · **Target:** Memetakan aplikasi .NET Framework dan merencanakan migrasi bertahap ke .NET 10, mengadaptasi layanan WCF lama ke CoreWCF/gRPC memakai [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer), menerapkan [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) dengan YARP, serta mengintegrasikan stored procedure legacy secara aman.

---

## Pemetaan .NET Framework, WCF → CoreWCF/gRPC, & Strangler Fig YARP

Gudang Surabaya PT Jati Rekaan Furnitama masih memakai aplikasi .NET Framework + WCF yang tidak bisa dimatikan sekaligus. Pendekatan modernisasi bertahap meliputi:

1. **Pemetaan .NET Framework ke .NET 10:** Inventarisasi dependency (`System.Web`, `WCF`, `EDMX`), jalankan .NET Upgrade Assistant untuk menilai kesiapan, dan pisahkan domain inti ke class library `.NET 10` sebelum memindahkan host.
2. **Strangler Fig dengan YARP:** YARP (Yet Another Reverse Proxy) berdiri di depan aplikasi gudang. Rute `GetBinStock` dialihkan ke service Inventory .NET 10 baru, sedangkan `ConfirmTransfer` tetap diarahkan ke layanan WCF lama tanpa mengubah handheld scanner client.
3. **WCF → CoreWCF / gRPC & Rekonsiliasi Stok:** Untuk kontrak SOAP/WCF yang masih dipakai handheld lama, **CoreWCF** menjaga kompatibilitas wire protocol, sedangkan service baru memakai **gRPC**. Job rekonsiliasi stok gudang Surabaya wajib **melaporkan selisih** antara ERP dan sistem lama secara eksplisit—bukan menimpa stok diam-diam.

```mermaid
flowchart LR
    HH["Handheld Gudang Surabaya"] --> YARP["YARP Reverse Proxy (Strangler Fig)"]
    YARP -->|GetBinStock| INV["Inventory Service (.NET 10)"]
    YARP -->|ConfirmTransfer| WCF["WCF Gudang Lama (.NET Framework)"]
    INV --> REC["Job Rekonsiliasi Stok"]
    WCF --> ACL["Anti-Corruption Layer"]
    ACL --> REC
```

---

## Integrasi Stored Procedure & Database Lama

- **Parameterized Command:** Saat memanggil stored procedure atau tabel legacy, wajib gunakan parameter eksplisit (`SqlParameter` / Dapper parameter) dan jangan pernah menggabungkan string input pengguna ke SQL.
- **Isolasi Tipe Lama:** Konversi kode status numerik atau format tanggal legacy di dalam repository/ACL sehingga entitas domain ERP tetap bersih.

> [!IMPORTANT]
> **Di production:** Saat menjalankan Strangler Fig dengan YARP, pertahankan kontrak payload endpoint yang sudah dipakai perangkat handheld gudang dan jalankan rekonsiliasi stok harian untuk memastikan tidak ada penyimpangan saldo fisik.

> [!WARNING]
> **Jebakan:** Menimpa stok ERP dengan angka dari sistem gudang lama secara otomatis saat rekonsiliasi akan menutupi selisih akibat barang hilang atau selisih pencatatan WO, sehingga audit inventory gagal.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpLegacy.slnx](kode/ErpLegacy.slnx) memodelkan modernisasi legacy:
- [Program.cs](kode/src/Belajar.LegacyApi/Program.cs): Router Strangler Fig YARP (`GetBinStock` -> `inventory-net10`, `ConfirmTransfer` -> `wcf-surabaya-legacy`), ACL rekonsiliasi stok WCF yang melaporkan selisih tanpa menimpa, serta guard parameterized stored procedure.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F03`, `M5-F04`) untuk sinkronisasi stok gudang Surabaya lewat adapter WCF ACL (selisih dilaporkan, tidak ditimpa diam-diam) dan Strangler Fig YARP (`GetBinStock` ke service baru, `ConfirmTransfer` ke sistem lama tanpa mengubah client).

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — YARP Strangler Route Table:** Petakan operasi `GetBinStock` ke `inventory-net10` dan `ConfirmTransfer` ke `wcf-surabaya-legacy`. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — WCF Stock Reconciler:** Bandingkan stok ERP dengan respons WCF gudang dan laporkan item yang berselisih tanpa menimpanya. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Legacy Stored Proc Param Guard:** Tolak pemanggilan stored procedure yang menyusun query dengan string concatenation. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — .NET Migration Readiness Scorer:** Evaluasi daftar dependency proyek `.NET Framework` untuk menentukan apakah siap ke `.NET 10` atau butuh CoreWCF. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Router YARP Strangler Fig, ACL rekonsiliasi stok WCF Surabaya, dan guard stored procedure siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
