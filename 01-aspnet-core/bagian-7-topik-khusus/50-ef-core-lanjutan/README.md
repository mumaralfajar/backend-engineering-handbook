# Modul 50 — EF Core Lanjutan di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 49 — AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · **Target:** Menerapkan `SaveChangesInterceptor` untuk [Audit Trail](../../../05-lampiran/glosarium.md#audit-trail) dan [Soft Delete](../../../05-lampiran/glosarium.md#soft-delete), menegakkan Global Query Filter multi-company, menggunakan Compiled Query, `ExecuteUpdateAsync`/`ExecuteDeleteAsync`, Temporal Table, dan mengoptimalkan performa [ORM](../../../05-lampiran/glosarium.md#orm) EF Core.

---

## Interceptor, Global Query Filter, & Temporal Table

Pada Mini ERP PT Jati Rekaan Furnitama, aturan lintas-entitas seperti soft delete dan isolasi perusahaan (`CompanyId`) tidak boleh bergantung pada ingatan developer di setiap endpoint:

1. **`SaveChangesInterceptor`:** Mencegat operasi `SaveChangesAsync()` sebelum dan sesudah commit untuk mengisi `UpdatedAtUtc`, mengubah `EntityState.Deleted` menjadi `IsDeleted = true`, dan menulis entri audit trail otomatis.
2. **Global Query Filter (`HasQueryFilter`):** Secara otomatis menyaring `IsDeleted == false` dan `CompanyId == currentCompanyId`. Data yang sudah di-soft-delete tidak pernah muncul kecuali dipanggil eksplisit lewat `IgnoreQueryFilters()` oleh endpoint audit yang berhak.
3. **Temporal Table & Value Converter:** SQL Server Temporal Table menyimpan riwayat perubahan harga material/barang secara otomatis sehingga kita bisa menanyakan `TemporalAsOf(utcTime)` untuk menghitung harga historis saat PO diterbitkan.

```mermaid
flowchart LR
    CMD["Perubahan Entitas (SaveChangesAsync)"] --> INT["SaveChangesInterceptor"]
    INT -->|Deleted -> IsDeleted = true| DB["SQL Server + Temporal Table"]
    INT -->|Catat before/after| AUD["Audit Trail"]
    Q["Query LINQ Biasa"] --> GQF["Global Query Filter (IsDeleted & CompanyId)"]
    GQF --> DB
```

---

## Compiled Query, Bulk Update (`ExecuteUpdate`), & Performa

- **Compiled Query (`EF.CompileAsyncQuery`):** Mengkompilasi ekspresi LINQ ke SQL satu kali agar query berfrekuensi tinggi (misalnya lookup SKU bahan baku) bebas overhead translasi berulang.
- **`ExecuteUpdateAsync` & `ExecuteDeleteAsync`:** Mengubah atau menghapus ribuan baris langsung di database tanpa memuat entitas ke `ChangeTracker`.

> [!IMPORTANT]
> **Di production:** Selalu gunakan `AsNoTracking()` dan projection `.Select(...)` ke DTO untuk endpoint baca agar EF Core tidak mengalokasikan snapshot change tracker untuk ratusan ribu objek.

> [!WARNING]
> **Jebakan:** `ExecuteUpdateAsync` dan `ExecuteDeleteAsync` berjalan langsung ke database dan **melewati** `SaveChangesInterceptor`. Jika memakai bulk update untuk mengarsipkan data, sertakan pembaruan kolom `UpdatedAtUtc`/`IsDeleted` serta audit secara eksplisit.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpEfAdv.slnx](kode/ErpEfAdv.slnx) memodelkan pola EF Core lanjutan:
- [Program.cs](kode/src/Belajar.EfAdvApi/Program.cs): `EfAdvancedCatalogService` dengan simulasi `SaveChangesInterceptor` (audit & soft delete), global query filter `IsDeleted` + `CompanyId` (flag eksplisit `includeDeleted`), query riwayat harga temporal `AsOf`, serta bulk update yang mencatat audit eksplisit.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F07`) untuk audit dan soft delete berbasis interceptor, global query filter soft delete & multi-company yang tidak bisa dilewati tanpa izin eksplisit, serta riwayat harga memakai temporal table.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — Soft Delete & Audit Interceptor:** Ubah penghapusan entitas menjadi soft delete dan catat perubahan ke audit log secara otomatis. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Multi-Company Query Filter:** Terapkan filter `CompanyId` & `IsDeleted` default dan tolak bypass tanpa izin eksplisit. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Temporal Price History Query:** Ambil harga barang yang berlaku pada titik waktu historis tertentu (`AsOf`). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Bulk Update Bypass Warning:** Tangani bulk update ala `ExecuteUpdateAsync` dengan menulis audit trail eksplisit karena interceptor dilewati. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Interceptor audit/soft delete, global query filter multi-company, dan riwayat harga temporal siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [49 · AI/LLM](../../bagian-6-integrasi/49-ai-llm/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [51 · Aspire lanjutan & cloud-native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md) →
