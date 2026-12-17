# Modul 27 · Authorization

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 26 (Authentication)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menerapkan [RBAC](../../../05-lampiran/glosarium.md#rbac) dan Policy-based Authorization (`AddAuthorizationBuilder().AddPolicy(...)`) pada endpoint Minimal API.
2. Mengimplementasikan [ABAC](../../../05-lampiran/glosarium.md#abac) / Resource-based Authorization (`IAuthorizationHandler` dan `IAuthorizationService.AuthorizeAsync`) berdasarkan nilai dokumen dan kepemilikan.
3. Menegakkan matriks approval Purchase Requisition (PR) berjenjang (`BR-05`) serta pemisahan tugas (`BR-07`) yang menolak self-approval dengan `403` bertipe `approval/self-approval-not-allowed`.
4. Menerapkan isolasi data multi-company (`JRF` vs `CV Rotan Rekaan`, `M2-F03`) yang mengembalikan `404` saat pengguna mengakses dokumen company lain agar keberadaan data tidak bocor.

---

## Konsep

### 1. RBAC, Policy-Based & Resource-Based (`IAuthorizationHandler`)

```mermaid
flowchart TD
    REQ["Request Approval PR / Akses PO"] --> COMP{"Company Cocok (JRF vs Rotan)?"}
    COMP -->|"Tidak"| E404["404 Not Found (Cegah Kebocoran ID)"]
    COMP -->|"Ya"| SOD{"Pembuat == Penyetuju atau Double Role?"}
    SOD -->|"Ya (BR-07)"| E403A["403 Forbidden (approval/self-approval-not-allowed)"]
    SOD -->|"Tidak"| TIER{"Level Role Memenuhi Nominal PR (BR-05)?"}
    TIER -->|"Tidak"| E403B["403 Forbidden (ProblemDetails)"]
    TIER -->|"Ya"| OK["200 OK (Approved / Next Tier)"]
```

- **Policy-based vs Resource-based:** `[Authorize(Policy = "RequirePurchasing")]` atau `.RequireAuthorization("RequirePurchasing")` memeriksa klaim statis sebelum handler berjalan. Untuk memeriksa apakah `SupervisorPurchasing` (batas <= Rp10.000.000) boleh menyetujui PR Rp45.000.000 atau apakah pembuat PR sama dengan penyetuju (`BR-07`), ASP.NET Core memakai `IAuthorizationService.AuthorizeAsync(User, resource, requirement)` dengan `AuthorizationHandler<TRequirement, TResource>`.
- **Multi-company isolation (`M2-F03`):** jika user `JRF` meminta `GET /api/v1/pos/{id}` milik `CV Rotan Rekaan`, kembalikan `404 Not Found` (bukan `403`), sehingga penyerang tidak dapat menebak eksistensi ID dokumen perusahaan lain.

### 2. Matriks Approval PR (`BR-05`) & Pemisahan Tugas (`BR-07`)

- `<= Rp10.000.000`: Supervisor Purchasing.
- `> Rp10.000.000 s.d. Rp100.000.000`: Supervisor Purchasing -> Manajer Purchasing.
- `> Rp100.000.000`: Supervisor Purchasing -> Manajer Purchasing -> Direktur.
- **Pemisahan tugas (`BR-07`):** pembuat PR tidak boleh menyetujui PR-nya sendiri, dan satu orang tidak boleh menyetujui dua level berbeda pada PR yang sama. Pelanggaran wajib mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) `403` dengan `type: "approval/self-approval-not-allowed"`.

> [!IMPORTANT]
> **Di production:** Daftarkan `AuthorizationHandler<TReq, TRes>` di DI container dan pastikan EF Core Global Query Filter juga memfilter `CompanyCode` secara otomatis agar tidak ada query yang lupa memeriksa batas perusahaan.

> [!WARNING]
> **Jebakan:** Mengembalikan `403 Forbidden` saat user company A mengakses ID dokumen milik company B membocorkan informasi bahwa ID tersebut memang ada di sistem. Gunakan `404 Not Found` untuk isolasi tenant/company.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpAuthz.slnx`) yang mengimplementasikan:

- `PrApprovalService`: matriks approval PR berjenjang `BR-05`, aturan pemisahan tugas `BR-07` (`approval/self-approval-not-allowed`), serta isolasi akses PO per company (`JRF` vs `CV Rotan Rekaan` -> `404`).
- `Program.cs`: endpoint `POST /api/v1/prs`, `POST /api/v1/prs/{id}/approve`, dan `GET /api/v1/pos/{id}`.
- `AuthzIntegrationTests`: memverifikasi Supervisor ditolak `403` saat menyetujui tier Manajer, self-approval ditolak `403` dengan tipe `approval/self-approval-not-allowed`, serta akses PO lintas company mengembalikan `404`.

```powershell
dotnet test kode\ErpAuthz.slnx
```

---

## Konvensi & best practice production

- **Enforce `BR-05` dan `BR-07` di domain/application service:** bukan sekadar menyembunyikan tombol di frontend.
- **Gunakan `type` ProblemDetails yang eksplisit:** mempermudah frontend menampilkan pesan yang tepat (mis. `approval/self-approval-not-allowed`).
- **Uji batas nominal tepat di ambang:** Rp10.000.000 vs Rp10.000.001 dan Rp100.000.000 vs Rp100.000.001.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memeriksa role tanpa memeriksa `MakerId` vs `ApproverId` | Pembuat PR dapat menyetujui pengajuannya sendiri | Simpan daftar approver per level dan tolak jika sama dengan `MakerId` |
| Mengembalikan `403` untuk dokumen company lain | Membocorkan keberadaan ID dokumen lintas tenant | Filter berdasarkan `CompanyCode` dan kembalikan `404` |
| Menentukan tier approval hanya dari klaim di client | Client bisa memanipulasi level approval | Hitung ulang level yang dibutuhkan di backend dari total PR |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitama (`JRF`)**, PR pembelian papan jati senilai Rp43.000.000 wajib melewati persetujuan berjenjang Supervisor Purchasing lalu Manajer Purchasing. Jika seorang Supervisor yang juga memegang peran pelaksana membuat PR tersebut dan mencoba menyetujuinya sendiri, ERP menolak dengan `403` (`approval/self-approval-not-allowed`).

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Bangun `PrApprovalMatrix` yang menentukan daftar level approval sesuai `BR-05`.
2. **Latihan 2 (`solusi/latihan-2/`):** Implementasikan `SegregationOfDutiesGuard` untuk menolak self-approval dan double-level approval (`BR-07`).
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `CompanyScopeFilter` yang mengembalikan `404` bila `CompanyCode` dokumen berbeda dari `CompanyCode` pengguna.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `WarehousePolicyEvaluator` untuk membatasi akses mutasi stok hanya ke gudang yang ditugaskan.

---

## Ringkasan dan Referensi resmi

- **RBAC + Policy + `IAuthorizationHandler`** menangani aturan peran statis hingga validasi kepemilikan dan nominal dokumen.
- **`BR-05`, `BR-07`, dan isolasi multi-company (`404`)** menjaga tata kelola persetujuan dan kerahasiaan data antarperusahaan.
- Referensi resmi:
  - [ASP.NET Core Policy-based Authorization](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies)
  - [Resource-based Authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resourcebased)

---

## Checkpoint capstone

- [x] Matriks approval PR `BR-05`, pemisahan tugas `BR-07` (`403 approval/self-approval-not-allowed`), dan isolasi multi-company (`404`) telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
