# Modul 27 · Authorization

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 26 · Authentication](../26-authentication/README.md)

Di [Modul 26](../26-authentication/README.md), Anda memastikan bahwa setiap request yang masuk ke API **PT Jati Rekaan Furnitama** membawa identitas yang sah melalui JSON Web Token ([JWT](../../../05-lampiran/glosarium.md#jwt)). Namun mengetahui *siapa* penelepon API belum menjawab pertanyaan yang paling menentukan dalam sistem ERP: *apa* yang boleh mereka lakukan terhadap dokumen bisnis bernilai puluhan hingga ratusan juta rupiah, dan data perusahaan mana yang boleh mereka lihat. Modul ini membangun lapisan [authorization](../../../05-lampiran/glosarium.md#authorization) di ASP.NET Core 10 yang memisahkan hak akses berdasarkan role, policy, atribut dokumen, pemisahan tugas, dan batas perusahaan.

Secara konkret, Anda akan menggabungkan autentikasi `JwtBearer` yang membaca identitas hanya dari `ClaimsPrincipal` terverifikasi dengan aturan bisnis ERP nyata: matriks approval Purchase Requisition (PR) berjenjang (`BR-05`), pencegahan self-approval dan double-level approval (`BR-07`), serta isolasi data multi-company (`M2-F03`) antara `PT Jati Rekaan Furnitama` (`JRF`) dan anak perusahaannya `CV Rotan Rekaan` (`ROTAN`). Setiap aturan dibuktikan langsung dengan integration test menggunakan `WebApplicationFactory<Program>` di proyek [`kode/`](kode/README.md).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan [RBAC](../../../05-lampiran/glosarium.md#rbac), policy-based authorization, dan [ABAC](../../../05-lampiran/glosarium.md#abac) (resource-based authorization) di ASP.NET Core 10, serta memilih mekanisme yang tepat untuk aturan statis maupun aturan yang bergantung pada state dokumen.
2. Mengonfigurasi `JwtBearerOptions` dengan `MapInboundClaims = false` serta membaca identitas aktor secara aman dari `ClaimsPrincipal` tanpa pernah mempercayai header HTTP buatan client.
3. Mengimplementasikan matriks approval PR berjenjang (`BR-05`) dan aturan pemisahan tugas (`BR-07`) yang menolak self-approval maupun double-level approval dengan status `403` dan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) bertipe `approval/self-approval-not-allowed`.
4. Menerapkan isolasi data multi-company (`M2-F03`) yang mengembalikan `404 Not Found` saat pengguna mengakses dokumen perusahaan lain agar keberadaan ID dokumen tidak bocor.
5. Menguji seluruh batas otorisasi, pemalsuan header, nilai ambang approval, dan skenario lintas perusahaan melalui integration test berbasis `WebApplicationFactory<Program>`.

## Konsep

### Masalah yang diselesaikan

Dalam sistem ERP manufaktur seperti milik **PT Jati Rekaan Furnitama**, kegagalan otorisasi bukan sekadar bug tampilan yang bisa ditutupi dengan menyembunyikan tombol di frontend. Jika seorang staf purchasing atau supervisor bisa menyetujui pengajuan pembeliannya sendiri hanya dengan memanggil endpoint `POST /api/v1/prs/{id}/approve` menggunakan `curl` atau Postman, kontrol internal perusahaan langsung runtuh. Begitu pula jika karyawan `JRF` bisa menebak ID Purchase Order milik `CV Rotan Rekaan` (`ROTAN`) dan mendapatkan respons `403 Forbidden`, penyerang atau pihak luar tetap memperoleh sinyal bahwa nomor dokumen tersebut memang ada di database.

Ada empat masalah inti yang harus diselesaikan oleh lapisan authorization di backend:

1. **Siapa yang menentukan identitas aktor?** Banyak prototipe awal membaca header seperti `X-Actor-Role` atau `X-Actor-Sub` untuk memudahkan pengujian manual. Di production, header HTTP sepenuhnya berada di bawah kendali client. Client dapat memalsukan `X-Actor-Role: Direktur` sambil tetap memakai token staf biasa. Identitas dan role wajib diekstrak eksklusif dari `ClaimsPrincipal` yang sudah divalidasi tanda tangan kriptografinya oleh middleware autentikasi.
2. **Kapan pengecekan role statis tidak lagi cukup?** Atribut `[Authorize(Roles = "SupervisorPurchasing")]` atau policy statis hanya memeriksa klaim pada token pengguna. Ia tidak tahu apakah PR bernilai Rp43.000.000 membutuhkan persetujuan berjenjang dua tahap, apakah aktor saat ini adalah pembuat PR itu sendiri (`MakerSub`), atau apakah PR tersebut sudah disetujui oleh orang yang sama pada tahap sebelumnya.
3. **Bagaimana cara mengembalikan respons penolakan yang konsisten dan aman?** Client frontend maupun sistem integrasi butuh sinyal yang jelas saat persetujuan ditolak karena self-approval (`403` dengan `type: "approval/self-approval-not-allowed"`), karena level role belum cukup (`403` dengan `type: "approval/insufficient-role-level"`), atau karena PR sudah selesai disetujui (`409` dengan `type: "approval/already-approved"`). Sebaliknya, untuk akses lintas perusahaan, respons justru harus disamarkan menjadi `404 Not Found` (`common/not-found`).
4. **Di mana batas antara framework authorization dan domain/application service?** Di ASP.NET Core, developer sering bingung antara menaruh seluruh logika di `IAuthorizationHandler` atau di service domain seperti `PrApprovalService`. Memahami kelebihan, keterbatasan, dan cara mengombinasikan keduanya menghindarkan Anda dari logika bisnis yang tercecer atau sulit diuji.

### Dari authentication ke authorization: mempercayai `ClaimsPrincipal`

[Authentication](../../../05-lampiran/glosarium.md#authentication) dan [authorization](../../../05-lampiran/glosarium.md#authorization) adalah dua tahap berbeda dalam pipeline middleware ASP.NET Core, dan urutannya tidak boleh tertukar. Middleware `app.UseAuthentication()` berjalan lebih dulu: ia membaca header `Authorization: Bearer <token>`, memverifikasi signature HMAC/RSA token terhadap `IssuerSigningKey`, memeriksa `ValidIssuer`, `ValidAudience`, dan masa berlaku (`ValidateLifetime`), lalu mengisi properti `HttpContext.User` dengan sebuah `ClaimsPrincipal`. Setelah itu barulah `app.UseAuthorization()` (serta endpoint handler) memeriksa apakah `HttpContext.User` diizinkan mengakses endpoint atau resource yang diminta.

Jika token tidak ada, kedaluwarsa, atau signature-nya tidak valid, sistem menolak request dengan status `401 Unauthorized`. Artinya sistem belum yakin *siapa* penelepon tersebut. Sebaliknya, jika token valid tetapi klaim atau atribut aktor tidak memenuhi syarat untuk aksi yang diminta, sistem menolak dengan `403 Forbidden`. Perbedaan antara `401` dan `403` sangat penting bagi client: `401` memicu alur refresh token atau login ulang, sedangkan `403` menandakan pengguna memang tidak berhak dan tidak ada gunanya mengulang request dengan token yang sama.

Di proyek `kode/` modul ini, ada detail konfigurasi kritis pada `JwtBearerOptions` yang sering membuat developer ASP.NET Core kebingungan saat pertama kali memakai JWT standar:

```csharp
// File: src/Belajar.AuthzApi/Program.cs
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, config) =>
    {
        string signingKey = config["Auth:SigningKey"]
            ?? throw new InvalidOperationException("Konfigurasi Auth:SigningKey wajib diisi.");
        if (Encoding.UTF8.GetByteCount(signingKey) < 32)
        {
            throw new InvalidOperationException("Auth:SigningKey minimal 32 byte.");
        }
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "erp-authz-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            RoleClaimType = "role",
            NameClaimType = "sub",
        };
    });
```

Secara historis, handler JWT di .NET melakukan pemetaan nama klaim (inbound claim mapping) yang mengubah klaim singkat standar OIDC seperti `sub` menjadi URI panjang `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier` dan `role` menjadi `http://schemas.microsoft.com/ws/2008/06/identity/claims/role`. Akibatnya, panggilan `user.FindFirstValue("sub")` diam-diam mengembalikan `null` walaupun payload JWT jelas berisi `"sub": "spv-jrf-1"`. Dengan menyetel `options.MapInboundClaims = false`, `RoleClaimType = "role"`, dan `NameClaimType = "sub"`, nama klaim di dalam `ClaimsPrincipal` tetap identik dengan nama klaim di payload JWT maupun Identity Provider seperti Microsoft Entra ID atau Keycloak.

Mengapa panjang `Auth:SigningKey` divalidasi minimal 32 byte saat startup? Untuk algoritma simetris `HMAC-SHA256` (`HS256`), standar kriptografi mensyaratkan kunci minimal 256 bit (32 byte) agar tahan terhadap serangan brute-force maupun kelemahan entropi. Melakukan fail-fast saat konfigurasi dibaca mencegah aplikasi berjalan di production dengan kunci lemah seperti `"secret"`.

Setelah `ClaimsPrincipal` terbentuk, helper `ReadVerifiedActor(ClaimsPrincipal user)` hanya membaca klaim `"sub"`, `"role"`, dan `"company"` dari token tersebut. Tidak ada pembacaan header `X-Actor-*`, query string, atau body request untuk menentukan siapa pembuat maupun penyetuju dokumen. Jika client tetap mengirimkan header `X-Actor-Role: ManajerPurchasing`, header itu diabaikan sepenuhnya oleh server.

### RBAC, Policy-based, dan Resource-based authorization (`ABAC`)

Di ASP.NET Core, model otorisasi berkembang dari level yang paling kasar hingga yang paling granular. Memahami spektrum ini membantu Anda menempatkan setiap aturan pada lapisan yang paling tepat dan mudah dirawat.

| Pendekatan | Mekanisme ASP.NET Core | Dasar Keputusan | Cocok Untuk | Keterbatasan Utama |
|---|---|---|---|---|
| Role-based ([RBAC](../../../05-lampiran/glosarium.md#rbac)) | `[Authorize(Roles = "...")]` atau `RequireRole(...)` | Daftar role di token pengguna | Pembatasan kasar per modul atau endpoint (mis. hanya `Auditor`) | Cepat menjadi rapuh jika kombinasi role berkembang atau syarat bergantung pada nominal transaksi |
| Policy-based | `AddAuthorizationBuilder().AddPolicy(...)` + `.RequireAuthorization("NamaPolicy")` | Kombinasi beberapa claim, role, atau `IAuthorizationRequirement` statis | Mengelompokkan syarat izin yang reusable di level endpoint (mis. `RequirePurchasing`) | Tetap berjalan *sebelum* handler memuat entity dari database, sehingga belum mengenal isi dokumen |
| Resource-based ([ABAC](../../../05-lampiran/glosarium.md#abac)) | `IAuthorizationService.AuthorizeAsync(User, resource, requirement)` + `AuthorizationHandler<TReq, TRes>` | Atribut pengguna + atribut resource/dokumen + konteks | Kepemilikan dokumen, batas nominal per role, status dokumen, isolasi tenant | Membutuhkan query resource lebih dulu; bila terlalu banyak aturan bisnis masuk ke handler, logika domain terpecah |
| Domain/Application Service | Validasi eksplisit di service (seperti `PrApprovalService`) + `PolicyViolationException` | State transisi dokumen lengkap & aturan bisnis (`BR-xx`) | Workflow persetujuan berjenjang dengan banyak kode error spesifik (`403`, `409`, `404`) | Tidak otomatis terintegrasi dengan metadata endpoint OpenAPI/Swagger tanpa anotasi tambahan |

Alur keputusan lengkap yang harus dilewati sebuah request approval PR atau akses PO di ERP **PT Jati Rekaan Furnitama** dapat digambarkan sebagai berikut:

```mermaid
flowchart TD
    REQ["Request dengan Bearer JWT"] --> AUTHN{"Token JWT Valid?"}
    AUTHN -->|"Tidak"| E401["401 Unauthorized"]
    AUTHN -->|"Ya"| COMP{"Company Cocok (JRF vs ROTAN)?"}
    COMP -->|"Tidak"| E404["404 Not Found (Cegah Kebocoran ID)"]
    COMP -->|"Ya"| SOD{"MakerSub == ActorSub atau Sudah Approve Sebelumnya?"}
    SOD -->|"Ya (BR-07)"| E403A["403 Forbidden (approval/self-approval-not-allowed)"]
    SOD -->|"Tidak"| DONE{"Semua Tahap Approval Selesai?"}
    DONE -->|"Ya"| E409["409 Conflict (approval/already-approved)"]
    DONE -->|"Tidak"| TIER{"Role Sesuai Tahap Aktif (BR-05)?"}
    TIER -->|"Tidak"| E403B["403 Forbidden (approval/insufficient-role-level)"]
    TIER -->|"Ya"| OK["200 OK (Approved / Next Tier)"]
```

Perhatikan bagaimana urutan pemeriksaan pada diagram di atas menentukan keamanan dan kejelasan respons API:

1. **Autentikasi berjalan sebelum semua logika bisnis.** Endpoint dipasangi `.RequireAuthorization()` sehingga request anonim langsung ditolak `401` sebelum masuk ke lambda endpoint.
2. **Isolasi company diperiksa lebih awal daripada aturan approval.** Jika user dari `JRF` mencoba menyetujui atau membaca dokumen milik `ROTAN`, sistem segera mengembalikan `404 Not Found` tanpa pernah memberi tahu apakah dokumen itu `PendingApproval`, `Approved`, atau milik siapa.
3. **Pemisahan tugas (`BR-07`) dan status dokumen (`409`) diperiksa secara terpisah dari kecukupan level role (`BR-05`).** Jika pembuat PR (`MakerSub`) kebetulan juga memiliki role `SupervisorPurchasing`, alasan penolakannya bukan karena role-nya kurang, melainkan karena ia tidak boleh menyetujui dokumen yang dibuatnya sendiri.

Kapan Anda sebaiknya memakai `AddAuthorizationBuilder().AddPolicy(...)` bersama `AuthorizationHandler<TRequirement, TResource>`, dan kapan cukup menaruhnya di application service seperti `PrApprovalService`?

Gunakan **Policy-based Authorization** untuk gerbang level endpoint yang hanya bergantung pada klaim JWT, misalnya memastikan hanya pengguna dengan klaim `"company"` bernilai aktif atau memiliki salah satu role purchasing yang boleh memanggil grup endpoint `/api/v1/prs`. Contoh konfigurasi di `Program.cs` bila aplikasi memiliki banyak modul:

```csharp
// Pseudo-code, tidak untuk dijalankan: contoh perluasan policy di Program.cs
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("RequirePurchasing", policy =>
        policy.RequireRole("SupervisorPurchasing", "ManajerPurchasing", "Direktur"));
```

Sementara itu, untuk aturan yang bergantung pada *resource* (dokumen yang baru diambil dari database), ASP.NET Core menyediakan `IAuthorizationService.AuthorizeAsync(User, document, requirement)` yang memanggil `AuthorizationHandler<TRequirement, TResource>`. Pola `AuthorizationHandler` sangat bersih ketika satu kebijakan otorisasi dipakai ulang oleh banyak endpoint berbeda (misalnya `CanReadCompanyDocument` dipakai oleh endpoint PR, PO, Goods Receipt, dan Invoice). Anda juga dapat memanggil `context.Fail(new AuthorizationFailureReason(this, "approval/self-approval-not-allowed"))` di dalam handler agar alasan kegagalan dapat dipetakan menjadi `ProblemDetails`.

Namun, pada workflow transaksi yang kompleks seperti approval berjenjang dengan banyak cabang error bisnis (`404` lintas company, `403` self-approval, `409` already-approved, `403` insufficient-role-level), menaruh validasi transisi di application/domain service (`PrApprovalService`) memiliki trade-off yang lebih baik: seluruh state machine persetujuan terkumpul di satu tempat, mudah di-unit-test tanpa HTTP pipeline, dan bisa mengembalikan `PolicyViolationException` dengan `StatusCode` serta `Type` RFC 9457 yang presisi. Di proyek `kode/` modul ini, endpoint menggunakan `.RequireAuthorization()` sebagai gerbang autentikasi wajib, lalu mendelegasikan otorisasi berbasis resource (`BR-05`, `BR-07`, `M2-F03`) ke `PrApprovalService`.

### Matriks approval PR berjenjang (`BR-05`) dan pemisahan tugas (`BR-07`)

Pada proses pengadaan barang di **PT Jati Rekaan Furnitama**, nilai total Purchase Requisition menentukan berapa lapis persetujuan yang harus dilalui sebelum PR dapat dikonversi menjadi Purchase Order. Berdasarkan aturan bisnis `BR-05`, matriks approval dibagi menjadi tiga tingkat ambang batas:

| Rentang Nilai PR (`TotalAmount`) | Jumlah Tahap | Urutan Role yang Wajib Menyetujui |
|---|---|---|
| `<= Rp10.000.000` | 1 tahap | `SupervisorPurchasing` |
| `> Rp10.000.000` s.d. `Rp100.000.000` | 2 tahap | `SupervisorPurchasing` -> `ManajerPurchasing` |
| `> Rp100.000.000` | 3 tahap | `SupervisorPurchasing` -> `ManajerPurchasing` -> `Direktur` |

Ada tiga keputusan desain penting di balik implementasi `PrApprovalService`:

1. **Matriks dihitung ulang di backend saat PR dibuat, bukan dikirim dari client.** Client hanya mengirimkan `{ "totalAmount": 43000000 }`. Method `PrApprovalService.ComputeRequiredLevels(decimal totalAmount)` menentukan sendiri daftar `RequiredLevels`. Jika client mencoba mengirim field tambahan seperti `requiredLevels: ["SupervisorPurchasing"]` untuk PR senilai Rp150.000.000, properti tersebut tidak ada di `CreatePrRequest` sehingga diabaikan oleh JSON deserializer.
2. **Persetujuan bersifat berurutan (sequential), bukan paralel sembarangan.** `currentStep = pr.ApprovedBySubs.Count` menunjuk tepat ke indeks `pr.RequiredLevels[currentStep]`. Artinya, untuk PR senilai Rp43.000.000, `ManajerPurchasing` tidak bisa langsung melompati tahap 1 sebelum `SupervisorPurchasing` menyetujui terlebih dahulu. Jika `ManajerPurchasing` mencoba menyetujui di tahap 0, sistem menolak dengan `403` `approval/insufficient-role-level` karena tahap tersebut membutuhkan `SupervisorPurchasing`.
3. **Pemisahan tugas (`BR-07`) menegakkan dua larangan sekaligus.** Pertama, *no self-approval*: `pr.MakerSub == actorSub` ditolak karena orang yang mengajukan pembelian tidak boleh mengesahkan pengajuannya sendiri. Kedua, *no double-level approval*: `pr.ApprovedBySubs.Contains(actorSub)` ditolak karena satu pengguna yang kebetulan memiliki dua jabatan (atau berganti role) tidak boleh menyetujui dua tahap berbeda pada PR yang sama. Pelanggaran kedua kondisi ini menghasilkan `403 Forbidden` dengan Problem Details `type: "approval/self-approval-not-allowed"`.

Perhatikan pula mengapa `TotalAmount` memakai tipe `decimal` (`10_000_000m`, `100_000_000m`), bukan `double` atau `float`. Nilai uang tidak boleh memakai floating-point biner karena kesalahan pembulatan dapat menggeser nilai tepat di ambang batas Rp10.000.000 atau Rp100.000.000. Selain itu, angka batas harus selalu diuji di kedua sisi titik potong: `10_000_000m` (1 level) versus `10_000_001m` (2 level), serta `100_000_000m` (2 level) versus `100_000_001m` (3 level). Kesalahan tanda `<` vs `<=` pada ambang batas adalah bug klasik yang baru ketahuan saat ada transaksi bernilai bulat Rp10 juta atau Rp100 juta.

### Isolasi data multi-company (`M2-F03`): `404 Not Found` vs `403 Forbidden`

Dalam arsitektur multi-tenant atau multi-company, **PT Jati Rekaan Furnitama** (`JRF`) dan **CV Rotan Rekaan** (`ROTAN`) berbagi aplikasi dan database yang sama, tetapi setiap dokumen transaksi (`PurchaseRequisition`, `PurchaseOrderDoc`) memiliki kolom `CompanyCode`. Aturan `M2-F03` mewajibkan isolasi penuh: pengguna yang login di bawah perusahaan `JRF` tidak boleh membaca, mengubah, atau menyetujui dokumen milik `ROTAN`.

Sekilas, mengembalikan `403 Forbidden` ketika pengguna `JRF` meminta `GET /api/v1/pos/PO-ROTAN-001` tampak masuk akal karena pengguna tersebut memang "tidak diizinkan" melihat PO itu. Namun dari perspektif keamanan (OWASP API Security Top 10: *Broken Object Level Authorization* / BOLA), mengembalikan `403` untuk dokumen yang ada dan `404` untuk dokumen yang tidak ada menciptakan **existence oracle** (pembocor keberadaan data). Penyerang yang terautentikasi di `JRF` cukup melakukan enumerasi ID (`PO-ROTAN-001`, `PO-ROTAN-002`, atau angka berurutan) dan membedakan respons `403` vs `404` untuk mengetahui dokumen mana saja yang eksis di perusahaan lain, bahkan memperkirakan volume transaksi kompetitor atau anak usaha lain.

Karena itu, `PrApprovalService.GetPo` dan `PrApprovalService.ApprovePr` menyatukan kondisi "dokumen tidak ada di dictionary" dan "dokumen ada tetapi `CompanyCode != actorCompany`" ke dalam satu respons yang identik:

```csharp
// File: src/Belajar.AuthzApi/PrApprovalService.cs
    public PurchaseOrderDoc GetPo(string id, string actorCompany)
    {
        if (!_pos.TryGetValue(id, out PurchaseOrderDoc? po) || po.CompanyCode != actorCompany)
            throw new PolicyViolationException(404, "common/not-found", "PO tidak ditemukan");
        return po;
    }
```

Kedua kasus menghasilkan status HTTP `404`, `type: "common/not-found"`, dan pesan detail yang persis sama (`"PO tidak ditemukan"`). Penyerang tidak dapat membedakan apakah `PO-ROTAN-001` benar-benar tidak pernah dibuat atau dimiliki oleh perusahaan lain.

Di aplikasi production yang memakai Entity Framework Core dan SQL Server, pemeriksaan manual `if (po.CompanyCode != actorCompany)` di setiap method sangat rentan terlupakan saat jumlah endpoint bertambah menjadi puluhan. Solusi defense-in-depth di EF Core adalah memasang **Global Query Filter** pada `DbContext` (`.HasQueryFilter(e => e.CompanyCode == _tenantContext.CompanyCode)`) sehingga setiap query LINQ otomatis menyisipkan klausa `WHERE CompanyCode = @company` di SQL. Dengan begitu, query untuk dokumen perusahaan lain secara alami menghasilkan `null`, lalu controller/endpoint cukup mengembalikan `404 Not Found`. Namun, tetap waspada pada method yang memakai `.IgnoreQueryFilters()` (misalnya job background atau auditor lintas perusahaan) agar tidak membocorkan data ke endpoint reguler.

## Praktik

Pada bagian ini kita membedah proyek nyata di folder [`kode/`](kode/README.md) (`ErpAuthz.slnx`) langkah demi langkah, dari konfigurasi proyek hingga integration test yang memverifikasi seluruh aturan otorisasi.

### Langkah 1 · Menyiapkan project dan dependency `JwtBearer`

Struktur solusi `ErpAuthz.slnx` memisahkan proyek API (`src/Belajar.AuthzApi`) dan proyek integration test (`tests/Belajar.AuthzApi.Tests`). Mari kita periksa file proyek `Belajar.AuthzApi.csproj`:

```xml
<!-- File: src/Belajar.AuthzApi/Belajar.AuthzApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Authentication.JwtBearer" Version="10.0.16" />
    <PackageReference Include="Microsoft.Bcl.Cryptography" Version="11.0.1" />
  </ItemGroup>
</Project>
```

Perhatikan dua hal pada file proyek ini:

- `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` diaktifkan agar potensi null-reference saat membaca klaim atau mencari dokumen di dictionary langsung tertangkap saat kompilasi.
- Versi `Microsoft.AspNetCore.Authentication.JwtBearer` di-pin secara eksplisit (`10.0.16`) bersama `Microsoft.Bcl.Cryptography` (`11.0.1`) untuk dukungan validasi JWT di .NET 10 tanpa wildcard versi.

### Langkah 2 · Mengonfigurasi `JwtBearerOptions` dan `ReadVerifiedActor`

Di `Program.cs`, kita mendaftarkan skema autentikasi `JwtBearerDefaults.AuthenticationScheme`, mengonfigurasi `TokenValidationParameters` via `AddOptions<JwtBearerOptions>`, lalu mengaktifkan middleware `UseAuthentication()` dan `UseAuthorization()` sebelum pemetaan endpoint.

```csharp
// File: src/Belajar.AuthzApi/Program.cs
using System.Security.Claims;
using System.Text;
using Belajar.AuthzApi;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, config) =>
    {
        string signingKey = config["Auth:SigningKey"]
            ?? throw new InvalidOperationException("Konfigurasi Auth:SigningKey wajib diisi.");
        if (Encoding.UTF8.GetByteCount(signingKey) < 32)
        {
            throw new InvalidOperationException("Auth:SigningKey minimal 32 byte.");
        }
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "erp-authz-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            RoleClaimType = "role",
            NameClaimType = "sub",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton<PrApprovalService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

// Identitas pengguna HANYA dibaca dari ClaimsPrincipal terautentikasi, bukan dari header X-Actor-* client.
static (string Sub, string Role, string Company) ReadVerifiedActor(ClaimsPrincipal user)
{
    string sub = user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Claim sub tidak ditemukan.");
    string role = user.FindFirstValue("role") ?? "Guest";
    string company = user.FindFirstValue("company") ?? "JRF";
    return (sub, role, company);
}
```

Mengapa konfigurasi `JwtBearerOptions` memakai `.AddOptions<JwtBearerOptions>(...).Configure<IConfiguration>(...)` alih-alih langsung memanggil `builder.Configuration` di dalam `.AddJwtBearer(options => ...)`? Pola `AddOptions<T>().Configure<IConfiguration>()` menunda pembacaan konfigurasi hingga service provider dibangun. Ini sangat berguna saat integration test memakai `WebApplicationFactory<Program>.ConfigureAppConfiguration(...)` untuk menyuntikkan `Auth:SigningKey` test tanpa menyentuh `appsettings.json` produksi.

Perhatikan juga `builder.Services.AddProblemDetails()` yang mendaftarkan layanan Problem Details bawaan ASP.NET Core (RFC 9457) agar setiap respons error dari `Results.Problem(...)` maupun exception handler memiliki format JSON yang seragam (`type`, `title`, `status`, `detail`).

### Langkah 3 · Mengimplementasikan `PrApprovalService` untuk `BR-05`, `BR-07`, dan isolasi company

Seluruh logika domain untuk matriks approval PR, pemisahan tugas, dan isolasi dokumen PO antarperusahaan berada di `PrApprovalService.cs`. Pada latihan dan modul lab ini, penyimpanan memakai `ConcurrentDictionary` in-memory agar test berjalan cepat tanpa dependensi database eksternal; dua PO awal (`PO-JRF-001` dan `PO-ROTAN-001`) di-seed di constructor untuk menguji skenario lintas perusahaan.

```csharp
// File: src/Belajar.AuthzApi/PrApprovalService.cs
using System.Collections.Concurrent;

namespace Belajar.AuthzApi;

public sealed record PurchaseRequisition(
    string Id,
    string CompanyCode,
    string MakerSub,
    decimal TotalAmount,
    List<string> RequiredLevels,
    List<string> ApprovedBySubs,
    string Status
);

public sealed record PurchaseOrderDoc(string Id, string CompanyCode, decimal TotalAmount);

public sealed class PolicyViolationException(int statusCode, string type, string detail) : Exception(detail)
{
    public int StatusCode { get; } = statusCode;
    public string Type { get; } = type;
}

public sealed class PrApprovalService
{
    private readonly ConcurrentDictionary<string, PurchaseRequisition> _prs = new();
    private readonly ConcurrentDictionary<string, PurchaseOrderDoc> _pos = new();

    public PrApprovalService()
    {
        _pos["PO-JRF-001"] = new PurchaseOrderDoc("PO-JRF-001", "JRF", 43_000_000m);
        _pos["PO-ROTAN-001"] = new PurchaseOrderDoc("PO-ROTAN-001", "ROTAN", 15_000_000m);
    }

    public static List<string> ComputeRequiredLevels(decimal totalAmount)
    {
        if (totalAmount <= 10_000_000m) return ["SupervisorPurchasing"];
        if (totalAmount <= 100_000_000m) return ["SupervisorPurchasing", "ManajerPurchasing"];
        return ["SupervisorPurchasing", "ManajerPurchasing", "Direktur"];
    }

    public PurchaseRequisition CreatePr(string companyCode, string makerSub, decimal totalAmount)
    {
        string id = $"PR-{Guid.NewGuid().ToString("N")[..8]}";
        var pr = new PurchaseRequisition(
            id, companyCode, makerSub, totalAmount,
            ComputeRequiredLevels(totalAmount), [], "PendingApproval"
        );
        _prs[id] = pr;
        return pr;
    }

    public PurchaseRequisition ApprovePr(string id, string actorSub, string actorRole, string actorCompany)
    {
        if (!_prs.TryGetValue(id, out PurchaseRequisition? pr) || pr.CompanyCode != actorCompany)
            throw new PolicyViolationException(404, "common/not-found", "PR tidak ditemukan");

        if (pr.MakerSub == actorSub || pr.ApprovedBySubs.Contains(actorSub))
            throw new PolicyViolationException(403, "approval/self-approval-not-allowed",
                "Pembuat atau penyetuju level sebelumnya tidak boleh menyetujui ulang (BR-07)");

        int currentStep = pr.ApprovedBySubs.Count;
        if (currentStep >= pr.RequiredLevels.Count)
            throw new PolicyViolationException(409, "approval/already-approved", "PR sudah disetujui penuh");

        string expectedRole = pr.RequiredLevels[currentStep];
        if (actorRole != expectedRole)
            throw new PolicyViolationException(403, "approval/insufficient-role-level",
                $"Tahap ini membutuhkan role {expectedRole}, bukan {actorRole}");

        var updatedApprovers = new List<string>(pr.ApprovedBySubs) { actorSub };
        string nextStatus = updatedApprovers.Count == pr.RequiredLevels.Count ? "Approved" : "PendingApproval";
        PurchaseRequisition updated = pr with { ApprovedBySubs = updatedApprovers, Status = nextStatus };
        _prs[id] = updated;
        return updated;
    }

    public PurchaseOrderDoc GetPo(string id, string actorCompany)
    {
        if (!_pos.TryGetValue(id, out PurchaseOrderDoc? po) || po.CompanyCode != actorCompany)
            throw new PolicyViolationException(404, "common/not-found", "PO tidak ditemukan");
        return po;
    }
}
```

Perhatikan bagaimana `PurchaseRequisition` dimodelkan sebagai `sealed record` yang immutable pada properti skalarnya, dan saat approval berhasil di `ApprovePr`, kita membuat salinan `updatedApprovers` (`new List<string>(pr.ApprovedBySubs) { actorSub }`) lalu menghasilkan record baru via ekspresi `with`. Pola ini mencegah mutasi list di tempat yang bisa memicu race condition saat dibaca thread lain. (Catatan: di production dengan multi-request konkuren terhadap PR yang sama, operasi read-modify-write `_prs[id] = updated` ini digantikan oleh transaksi database dengan optimistic concurrency `RowVersion` atau pessimistic lock seperti yang Anda pelajari di Bagian II.)

### Langkah 4 · Memetakan endpoint Minimal API dengan `ProblemDetails`

Berikutnya, `Program.cs` memetakan tiga endpoint Minimal API yang semuanya dilindungi `.RequireAuthorization()` dan menerjemahkan `PolicyViolationException` menjadi respons RFC 9457 `ProblemDetails`:

```csharp
// File: src/Belajar.AuthzApi/Program.cs
app.MapPost("/api/v1/prs", (CreatePrRequest body, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    return Results.Ok(svc.CreatePr(actor.Company, actor.Sub, body.TotalAmount));
}).RequireAuthorization();

app.MapPost("/api/v1/prs/{id}/approve", (string id, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    try
    {
        return Results.Ok(svc.ApprovePr(id, actor.Sub, actor.Role, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
}).RequireAuthorization();

app.MapGet("/api/v1/pos/{id}", (string id, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    try
    {
        return Results.Ok(svc.GetPo(id, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
}).RequireAuthorization();

app.Run();

public sealed record CreatePrRequest(decimal TotalAmount);
public partial class Program;
```

Baris `public partial class Program;` di bagian paling bawah sangat penting untuk Minimal API dengan top-level statements agar proyek test (`Belajar.AuthzApi.Tests`) dapat mereferensikan `WebApplicationFactory<Program>`.

### Langkah 5 · Menulis integration test dengan `WebApplicationFactory` dan JWT test

Pengujian otorisasi yang hanya memanggil method C# secara terpisah belum cukup karena tidak menguji pipeline middleware `UseAuthentication()`, `UseAuthorization()`, maupun binding `ClaimsPrincipal` dari HTTP header. Di `AuthzIntegrationTests.cs`, kita membangun `AuthzTestFactory` yang menyuntikkan kunci signing khusus test ke konfigurasi in-memory dan menyediakan helper `IssueToken(sub, role, company)` untuk mencetak JWT valid bagi berbagai aktor simulasi.

```csharp
// File: tests/Belajar.AuthzApi.Tests/AuthzIntegrationTests.cs
    [Fact]
    public async Task RequestTanpaJwtDitolak401DanHeaderPalsuDiabaikan()
    {
        HttpClient anonClient = _factory.CreateClient();
        HttpResponseMessage unauth = await anonClient.PostAsJsonAsync("/api/v1/prs", new { totalAmount = 43_000_000m });
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        // Buat PR oleh spv-jrf-1
        HttpClient spv1 = CreateAuthenticatedClient("spv-jrf-1", "SupervisorPurchasing", "JRF");
        HttpResponseMessage createRes = await spv1.PostAsJsonAsync("/api/v1/prs", new { totalAmount = 43_000_000m });
        createRes.EnsureSuccessStatusCode();
        PurchaseRequisition pr = (await createRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!;

        // spv-jrf-2 menyetujui level 1
        HttpClient spv2 = CreateAuthenticatedClient("spv-jrf-2", "SupervisorPurchasing", "JRF");
        (await spv2.PostAsync($"/api/v1/prs/{pr.Id}/approve", null)).EnsureSuccessStatusCode();

        // spv-jrf-3 mencoba memalsukan header X-Actor-Role=ManajerPurchasing -> tetap ditolak 403!
        HttpClient spv3 = CreateAuthenticatedClient("spv-jrf-3", "SupervisorPurchasing", "JRF");
        var spoofed = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        spoofed.Headers.Add("X-Actor-Role", "ManajerPurchasing");
        spoofed.Headers.Add("X-Actor-Sub", "mgr-jrf-1");
        spoofed.Headers.Add("X-Actor-Company", "JRF");
        Assert.Equal(HttpStatusCode.Forbidden, (await spv3.SendAsync(spoofed)).StatusCode);
    }
```

Test kedua (`MatriksPrSodDanIsolasiCompanyDitegakkan`) menguji seluruh alur PR papan jati Rp43.000.000 secara end-to-end:
1. PR dibuat oleh `spv-jrf-1` dan otomatis mendapat `RequiredLevels = ["SupervisorPurchasing", "ManajerPurchasing"]`.
2. `spv-jrf-1` mencoba menyetujui PR buatannya sendiri -> ditolak `403 Forbidden` dengan `type == "approval/self-approval-not-allowed"`.
3. `spv-jrf-2` (Supervisor berbeda) menyetujui tahap 1 -> `200 OK`, status masih `PendingApproval`.
4. `spv-jrf-3` mencoba menyetujui tahap 2 yang membutuhkan `ManajerPurchasing` -> ditolak `403 Forbidden`.
5. `mgr-jrf-1` (`ManajerPurchasing`) menyetujui tahap 2 -> `200 OK`, status berubah menjadi `Approved`.
6. `spv-jrf-1` (`JRF`) meminta `GET /api/v1/pos/PO-ROTAN-001` -> ditolak `404 Not Found`.

### Menjalankan dan menguji

Jalankan suite integration test dari root repository atau dari dalam folder `kode/` menggunakan PowerShell:

```powershell
dotnet test 01-aspnet-core/bagian-3-production-ready/27-authorization/kode/ErpAuthz.slnx
```

Atau jalankan skrip verifikasi `uji.ps1` yang menjalankan build dan test dalam konfigurasi `Release`:

```powershell
pwsh -NoProfile -File .\01-aspnet-core\bagian-3-production-ready\27-authorization\kode\uji.ps1
```

Hasil yang diharapkan saat menjalankan `dotnet test`:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.AuthzApi -> ...\src\Belajar.AuthzApi\bin\Debug\net10.0\Belajar.AuthzApi.dll
  Belajar.AuthzApi.Tests -> ...\tests\Belajar.AuthzApi.Tests\bin\Debug\net10.0\Belajar.AuthzApi.Tests.dll
Test run for ...\tests\Belajar.AuthzApi.Tests\bin\Debug\net10.0\Belajar.AuthzApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 1 s - Belajar.AuthzApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

Penerapan otorisasi di lingkungan production ERP memerlukan disiplin di luar sekadar memasang `[Authorize]`. Berikut praktik standar yang wajib diterapkan tim backend:

1. **Selalu terapkan *default deny* dengan `FallbackPolicy` atau `.RequireAuthorization()` di group endpoint.** Jangan mengandalkan ingatan developer untuk menempelkan `.RequireAuthorization()` di setiap endpoint baru. Di ASP.NET Core, Anda dapat menyetel `FallbackPolicy` pada `AddAuthorizationBuilder().SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())` sehingga setiap endpoint tanpa atribut `[AllowAnonymous]` otomatis mewajibkan autentikasi.
2. **Enforce `BR-05` dan `BR-07` di domain/application service, bukan di frontend saja.** Menyembunyikan tombol "Approve" di UI hanyalah kenyamanan pengalaman pengguna (UX), bukan kontrol keamanan. Validasi wajib berjalan di backend sebelum perubahan state disimpan ke database.
3. **Gunakan `type` Problem Details yang eksplisit dan terdokumentasi.** Kode error terstruktur seperti `approval/self-approval-not-allowed`, `approval/insufficient-role-level`, dan `approval/already-approved` memudahkan frontend menampilkan pesan yang tepat dalam bahasa Indonesia tanpa bergantung pada pencocokan string `detail`.
4. **Uji nilai batas nominal tepat di ambang batas matriks.** Selalu sertakan test untuk `10_000_000m` vs `10_000_001m` dan `100_000_000m` vs `100_000_001m` untuk memastikan operator `<=` dan `>` tidak tertukar.
5. **Kunci nama klaim JWT dengan `MapInboundClaims = false`.** Tanpa pengaturan ini, upgrade library atau perbedaan provider identitas (Keycloak vs Entra ID) dapat mengubah nama klaim dari `"sub"`/`"role"` menjadi URI XML schema lawas, yang membuat ekstraksi klaim diam-diam gagal.
6. **Catat setiap penolakan otorisasi (`403` dan akses lintas company `404`) ke audit log terstruktur.** Di ERP, percobaan berulang kali untuk menyetujui PR milik sendiri atau mengakses ID PO perusahaan lain adalah indikator anomali yang perlu diawasi tim keamanan.

> [!IMPORTANT]
> **Di production:** Daftarkan `AuthorizationHandler<TReq, TRes>` di DI container untuk kebijakan otorisasi resource yang dipakai lintas modul, dan pastikan EF Core Global Query Filter memfilter `CompanyCode` secara otomatis pada seluruh query entitas multi-company agar tidak ada endpoint yang lupa memeriksa batas perusahaan.

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan otorisasi yang paling sering terjadi saat membangun API ASP.NET Core, lengkap dengan dampaknya dan cara memperbaikinya.

### 1. Membaca identitas aktor atau role dari header HTTP custom

```csharp
// File: Program.cs (salah — jangan lakukan di production!)
app.MapPost("/api/v1/prs/{id}/approve", (string id, HttpRequest req, PrApprovalService svc) =>
{
    string actorSub = req.Headers["X-Actor-Sub"].ToString();
    string actorRole = req.Headers["X-Actor-Role"].ToString();
    string actorCompany = req.Headers["X-Actor-Company"].ToString();
    return Results.Ok(svc.ApprovePr(id, actorSub, actorRole, actorCompany));
});
```

Akibatnya: siapa pun dapat memalsukan header `X-Actor-Role: Direktur` dan `X-Actor-Sub: dir-jrf-1` untuk menyetujui PR ratusan juta rupiah tanpa memiliki token direktur, bahkan mengatasnamakan pengguna lain di log persetujuan.

```csharp
// File: src/Belajar.AuthzApi/Program.cs (benar)
static (string Sub, string Role, string Company) ReadVerifiedActor(ClaimsPrincipal user)
{
    string sub = user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Claim sub tidak ditemukan.");
    string role = user.FindFirstValue("role") ?? "Guest";
    string company = user.FindFirstValue("company") ?? "JRF";
    return (sub, role, company);
}
```

### 2. Memeriksa role tanpa memeriksa `MakerSub` dan `ApprovedBySubs`

```csharp
// File: PrApprovalService.cs (salah — melanggar BR-07)
public PurchaseRequisition ApprovePr(string id, string actorSub, string actorRole, string actorCompany)
{
    if (!_prs.TryGetValue(id, out var pr) || pr.CompanyCode != actorCompany)
        throw new PolicyViolationException(404, "common/not-found", "PR tidak ditemukan");

    int currentStep = pr.ApprovedBySubs.Count;
    if (actorRole != pr.RequiredLevels[currentStep])
        throw new PolicyViolationException(403, "approval/insufficient-role-level", "Role tidak sesuai");

    // Langsung menyetujui tanpa mengecek apakah actorSub == pr.MakerSub!
    var updatedApprovers = new List<string>(pr.ApprovedBySubs) { actorSub };
    return pr with { ApprovedBySubs = updatedApprovers };
}
```

Akibatnya: seorang Supervisor Purchasing yang membuat PR Rp8.000.000 dapat langsung menyetujui PR-nya sendiri tanpa ada pengawasan pihak kedua. Pada kasus ekstrem di mana satu akun memegang dua role (misalnya merangkap Supervisor dan Manajer sementara), akun tersebut bisa menyetujui tahap 1 dan tahap 2 sekaligus pada PR Rp43.000.000.

```csharp
// File: src/Belajar.AuthzApi/PrApprovalService.cs (benar)
if (pr.MakerSub == actorSub || pr.ApprovedBySubs.Contains(actorSub))
    throw new PolicyViolationException(403, "approval/self-approval-not-allowed",
        "Pembuat atau penyetuju level sebelumnya tidak boleh menyetujui ulang (BR-07)");
```

### 3. Mengembalikan `403 Forbidden` untuk dokumen milik company lain

```csharp
// File: PrApprovalService.cs (salah — membocorkan eksistensi ID lintas tenant)
public PurchaseOrderDoc GetPo(string id, string actorCompany)
{
    if (!_pos.TryGetValue(id, out PurchaseOrderDoc? po))
        throw new PolicyViolationException(404, "common/not-found", "PO tidak ditemukan");

    if (po.CompanyCode != actorCompany)
        throw new PolicyViolationException(403, "authz/cross-company-forbidden", "PO milik perusahaan lain");

    return po;
}
```

Akibatnya: pengguna dari perusahaan `JRF` yang mencoba mengakses `PO-ROTAN-001` mendapat `403`, sedangkan untuk `PO-ROTAN-999` mendapat `404`. Perbedaan kode status ini memberi tahu pihak luar nomor PO mana saja yang valid di `CV Rotan Rekaan`.

```csharp
// File: src/Belajar.AuthzApi/PrApprovalService.cs (benar)
public PurchaseOrderDoc GetPo(string id, string actorCompany)
{
    if (!_pos.TryGetValue(id, out PurchaseOrderDoc? po) || po.CompanyCode != actorCompany)
        throw new PolicyViolationException(404, "common/not-found", "PO tidak ditemukan");
    return po;
}
```

> [!WARNING]
> **Jebakan:** Mengembalikan `403 Forbidden` saat user company A mengakses ID dokumen milik company B membocorkan informasi bahwa ID tersebut memang ada di sistem. Gunakan `404 Not Found` untuk isolasi tenant/company agar tidak menciptakan *existence oracle*.

### 4. Menerima daftar level approval atau status dari payload request client

```csharp
// File: Program.cs (salah — client mengendalikan matriks approval)
public sealed record UnsafeCreatePrRequest(decimal TotalAmount, List<string> RequiredLevels);

app.MapPost("/api/v1/prs", (UnsafeCreatePrRequest body, ClaimsPrincipal user, PrApprovalService svc) =>
{
    // Jika service langsung menyimpan body.RequiredLevels, client bisa mengirim 1 level saja
    // untuk pembelian bernilai Rp150.000.000!
});
```

Akibatnya: penyerang yang memodifikasi payload JSON di jaringan dapat memangkas jalur persetujuan dari 3 tahap (hingga Direktur) menjadi 1 tahap saja, melanggar tata kelola pengeluaran perusahaan.

```csharp
// File: src/Belajar.AuthzApi/PrApprovalService.cs (benar — backend menghitung matriks)
public PurchaseRequisition CreatePr(string companyCode, string makerSub, decimal totalAmount)
{
    string id = $"PR-{Guid.NewGuid().ToString("N")[..8]}";
    var pr = new PurchaseRequisition(
        id, companyCode, makerSub, totalAmount,
        ComputeRequiredLevels(totalAmount), [], "PendingApproval"
    );
    _prs[id] = pr;
    return pr;
}
```

## Di dunia nyata

Pada operasional **PT Jati Rekaan Furnitama** (`JRF`) di Jepara, bagian pengadaan rutin mengajukan pembelian bahan baku kayu jati perhutani, MDF, serta perlengkapan finishing dengan nilai yang bervariasi. Sebuah PR pembelian papan jati senilai Rp43.000.000 tidak boleh langsung terbit menjadi Purchase Order hanya dengan persetujuan satu orang. Melalui aturan `BR-05`, sistem mewajibkan persetujuan berjenjang dari `SupervisorPurchasing` terlebih dahulu, baru kemudian diteruskan ke `ManajerPurchasing`. Jika nilai pembelian melonjak di atas Rp100.000.000—misalnya pengadaan kontainer kayu jati proyek hotel—tahap ketiga oleh `Direktur` otomatis aktif tanpa perlu intervensi manual.

Di sisi lain, dinamika tim lapangan sering membuat seorang Supervisor Purchasing ikut menginput draf PR karena staf administrasi sedang cuti. Ketika hal itu terjadi, aturan `BR-07` memastikan sang Supervisor tidak bisa menyetujui PR buatannya sendiri (`403` `approval/self-approval-not-allowed`); PR tersebut harus dialihkan ke Supervisor lain atau eskalasi sesuai kebijakan perusahaan agar prinsip *four-eyes principle* tetap terjaga saat audit keuangan tahunan.

Hal yang sama berlaku untuk pemisahan gudang dan entitas bisnis. Grup usaha memiliki **PT Jati Rekaan Furnitama** (`JRF`) di Jepara serta anak perusahaan **CV Rotan Rekaan** (`ROTAN`) di Cirebon. Selain mengisolasi dokumen PR dan PO antarentitas dengan respons `404` (`M2-F03`), tim gudang Jepara (`WH-JEPARA`) dan gudang distribusi Surabaya (`WH-SURABAYA`) juga membutuhkan pembatasan berbasis atribut lokasi agar operator gudang Surabaya tidak keliru mencatat penerimaan barang atau mutasi stok ke gudang Jepara. Pola pembatasan berbasis atribut lokasi gudang ini Anda praktikkan secara langsung pada Latihan 4.

## Latihan

Seluruh latihan di bawah ini memiliki implementasi referensi di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung sebagai single-file C# program (`dotnet run .\NamaFile.cs`).

1. **[Dasar]** Buat implementasi `PrApprovalMatrix` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) yang memetakan nominal PR (`decimal total`) ke daftar level approval berjenjang sesuai `BR-05` (`<= 10_000_000m`, `<= 100_000_000m`, dan `> 100_000_000m`).
   - *Kriteria selesai:* `dotnet run .\PrApprovalMatrix.cs` di folder `solusi/latihan-1/` berjalan tanpa exception dan mencetak `LULUS PrApprovalMatrix` (menguji nilai tepat di batas `10_000_000m`, `43_000_000m`, dan `120_000_000m`).
2. **[Menengah]** Buat `SegregationOfDutiesGuard` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang mengevaluasi apakah kandidat penyetuju (`candidateSub`) boleh menyetujui sebuah PR berdasarkan `makerSub` dan daftar `previousApprovers` (`BR-07`).
   - *Kriteria selesai:* `dotnet run .\SegregationOfDutiesGuard.cs` di folder `solusi/latihan-2/` menolak self-approval (`candidateSub == makerSub`), menolak double-level approval (`previousApprovers.Contains(candidateSub)`), mengizinkan penyetuju berbeda, dan mencetak `LULUS SegregationOfDutiesGuard`.
3. **[Menengah]** Implementasikan `CompanyScopeFilter` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) yang menentukan kode status HTTP saat pengguna dari suatu perusahaan mengakses dokumen milik perusahaan tertentu (`M2-F03`).
   - *Kriteria selesai:* `dotnet run .\CompanyScopeFilter.cs` di folder `solusi/latihan-3/` mengembalikan `200` untuk company yang sama (`JRF` vs `JRF`), mengembalikan `404` (bukan `403`) untuk akses lintas company (`ROTAN` vs `JRF`), dan mencetak `LULUS CompanyScopeFilter`.
4. **[Tantangan]** Implementasikan `WarehousePolicyEvaluator` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) untuk menegakkan otorisasi berbasis atribut lokasi gudang (ABAC): membatasi operasi mutasi stok hanya ke gudang yang ditugaskan kepada staf gudang terkait (`WH-JEPARA` vs `WH-SURABAYA`).
   - *Kriteria selesai:* `dotnet run .\WarehousePolicyEvaluator.cs` di folder `solusi/latihan-4/` mengizinkan `gudang.jepara` memutasi `WH-JEPARA`, menolak `gudang.jepara` memutasi `WH-SURABAYA`, dan mencetak `LULUS WarehousePolicyEvaluator`.

## Ringkasan

- **Authentication != Authorization:** `JwtBearer` memverifikasi siapa pengguna (`401` bila gagal), sedangkan lapisan authorization menentukan apa yang boleh dilakukan terhadap resource (`403` atau `404` bila gagal).
- **Selalu baca aktor dari `ClaimsPrincipal` terverifikasi:** setel `MapInboundClaims = false`, `RoleClaimType = "role"`, dan `NameClaimType = "sub"` pada `JwtBearerOptions`, lalu abaikan header custom seperti `X-Actor-*` dari client.
- **Gabungkan Policy-based dan Resource-based/Domain enforcement:** gunakan policy statis (`.RequireAuthorization(...)`) untuk gerbang endpoint, dan validasi state dokumen (`BR-05`, `BR-07`) di service/handler yang mengembalikan `ProblemDetails` RFC 9457 terstruktur.
- **Matriks `BR-05` dan SoD `BR-07` wajib ditegakkan di backend:** hitung `RequiredLevels` dari `TotalAmount` bertipe `decimal` di server, tolak self-approval maupun double-level approval dengan `403` bertipe `approval/self-approval-not-allowed`, dan uji titik potong batas nominal.
- **Isolasi multi-company (`M2-F03`) wajib mengembalikan `404`:** menyamakan respons "dokumen tidak ada" dan "dokumen milik perusahaan lain" menjadi `404 Not Found` mencegah kebocoran ID dokumen lintas tenant.

## Referensi resmi

- [Policy-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies) — Dokumentasi resmi Microsoft Learn tentang `AuthorizationBuilder`, policy, dan requirement.
- [Resource-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resourcebased) — Panduan resmi `IAuthorizationService` dan `AuthorizationHandler<TRequirement, TResource>`.
- [Role-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/roles) — Dokumentasi resmi RBAC dan pemetaan role claim.
- [Configure JWT bearer authentication in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-jwt-bearer-authentication) — Panduan resmi konfigurasi `JwtBearerOptions` dan `TokenValidationParameters`.
- [RFC 9457 · Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457) — Spesifikasi standar format respons error HTTP JSON (`type`, `title`, `status`, `detail`).

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md):

- [x] Matriks approval PR berjenjang `BR-05` (`<= 10jt`, `<= 100jt`, `> 100jt`), pemisahan tugas `BR-07` (`403` dengan `type: "approval/self-approval-not-allowed"`), serta isolasi multi-company `M2-F03` (`404` untuk akses lintas company) telah diterapkan dan diuji pada proyek [`kode/`](kode/README.md).
- [ ] Saat mengintegrasikan ke aplikasi capstone penuh dengan SQL Server dan EF Core, pastikan Global Query Filter `CompanyCode` aktif di `DbContext` dan `AuthorizationHandler` terdaftar di DI container untuk seluruh modul transaksi.

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
