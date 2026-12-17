# Modul 26 · Authentication

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 22 · Request pipeline & cross-cutting concerns](../../bagian-2-fondasi-framework/22-request-pipeline-dan-cross-cutting-concerns/README.md), [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di Bagian II, Anda membangun fondasi API dan transaksi database untuk sistem ERP **PT Jati Rekaan Furnitama**. Namun hingga titik itu, seluruh endpoint masih terbuka atau mengasumsikan identitas pemanggil sudah diketahui. Di lingkungan production, setiap permintaan HTTP yang masuk ke API harus dibuktikan identitasnya secara kriptografis sebelum menyentuh logika bisnis maupun database. Tanpa lapisan [authentication](../../../05-lampiran/glosarium.md#authentication) yang benar, pembatasan hak akses di modul berikutnya tidak memiliki dasar yang dapat dipercaya.

Modul ini membahas arsitektur autentikasi di ASP.NET Core 10 dari dua sisi: mekanisme verifikasi kredensial dan sesi internal (password hashing lambat, perbandingan constant-time, penerbitan [JWT](../../../05-lampiran/glosarium.md#jwt) berumur pendek, serta rotasi refresh token dengan reuse detection), sekaligus integrasinya dengan penyedia identitas eksternal melalui [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) dan [OIDC](../../../05-lampiran/glosarium.md#oidc) (Keycloak di lokal dan Microsoft Entra ID di production). Anda juga akan mempraktikkan cara menguji seluruh alur autentikasi dan kedaluwarsa token secara deterministik menggunakan `TimeProvider` dan `WebApplicationFactory` tanpa bergantung pada server identitas eksternal saat CI.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang pipeline `UseAuthentication()` dan `UseAuthorization()` di ASP.NET Core 10 beserta konfigurasi `JwtBearerOptions` (`MapInboundClaims`, `TokenValidationParameters`, dan `ProblemDetails` untuk respons `401 Unauthorized`).
2. Membedakan kasus penggunaan ASP.NET Core Identity (manajemen akun internal, [MFA](../../../05-lampiran/glosarium.md#mfa), dan Passkeys) dengan arsitektur stateless JWT Bearer yang terhubung ke OIDC Identity Provider (Microsoft Entra ID / Keycloak).
3. Mengimplementasikan verifikasi password memakai PBKDF2 (`PasswordHasher<TUser>` atau `Rfc2898DeriveBytes.Pbkdf2`) serta membandingkan hash menggunakan `CryptographicOperations.FixedTimeEquals` untuk mencegah timing side-channel attack.
4. Membangun mekanisme rotasi refresh token berbasis `FamilyId` yang mendeteksi pemakaian ulang token lama (reuse detection) dan mencabut seluruh keluarga token terkait secara otomatis.
5. Menguji login, validasi klaim `sub`/`role`/`company`, penolakan token kedaluwarsa, dan pencabutan keluarga refresh token secara deterministik dengan menyuntikkan `TimeProvider` tiruan di integration test.

## Konsep

### Masalah yang diselesaikan

Pada sistem ERP **PT Jati Rekaan Furnitama**, berbagai peran berinteraksi dengan API yang sama: staf purchasing menerbitkan purchase order, staf gudang di Jepara dan Surabaya mencatat penerimaan barang, staf finance memproses tagihan supplier, dan auditor memeriksa riwayat transaksi. Bila setiap endpoint harus memvalidasi identitas pengguna secara manual—misalnya membaca header `X-User-Id` atau `X-Company-Code` yang dikirim client—siapa pun dapat memalsukan identitas dengan mengubah header HTTP menggunakan `curl` atau Postman.

Di sisi lain, menyimpan session state di memori server web tunggal membuat aplikasi sulit di-scale secara horizontal di balik load balancer. Jika instance server pertama menyimpan sesi login di RAM, permintaan kedua yang diarahkan load balancer ke instance kedua akan dianggap belum login. Solusi standar untuk API modern adalah autentikasi [stateless](../../../05-lampiran/glosarium.md#stateless) berbasis token yang ditandatangani secara kriptografis: server tidak perlu menyimpan daftar access token aktif di memori untuk memverifikasi keabsahan setiap request, cukup memverifikasi tanda tangan digital, penerbit (`Issuer`), penerima (`Audience`), dan masa berlaku (`exp` dan `nbf`) token tersebut.

Namun pendekatan stateless menghadirkan tantangan baru. Access token yang sudah terbit tidak mudah dicabut sebelum masa berlakunya habis. Jika masa berlaku dibuat terlalu panjang (misalnya 30 hari), token yang bocor memberi penyerang akses jangka panjang. Sebaliknya, jika dibuat pendek (misalnya 15 menit) tanpa mekanisme pembaruan, pengguna ERP akan dipaksa login berulang kali di tengah pekerjaan. Karena itu, sistem membutuhkan pasangan access token berumur pendek dan refresh token yang dapat dirotasi serta dicabut ketika terindikasi dicuri.

### Alur authentication middleware dan arsitektur scheme di ASP.NET Core

ASP.NET Core memisahkan secara tegas antara **authentication** (membuktikan *siapa* pemanggil request) dan **authorization** (menentukan *apa* yang boleh dilakukan pemanggil tersebut). Pemisahan ini tercermin langsung pada urutan middleware di request pipeline: `app.UseAuthentication()` harus selalu dipanggil sebelum `app.UseAuthorization()`.

```mermaid
flowchart LR
    REQ["HTTP Request + Bearer JWT"] --> AUTH["UseAuthentication() / JwtBearerHandler"]
    AUTH -->|"Token kosong / expired / signature salah"| E401["401 Unauthorized (ProblemDetails)"]
    AUTH -->|"Valid"| CLM["ClaimsPrincipal (sub, role, company)"]
    CLM --> AUTHZ["UseAuthorization()"]
    AUTHZ -->|"Lolos policy"| END["Minimal API Endpoint"]
```

Di balik layar, ASP.NET Core menggunakan konsep **Authentication Scheme**. Sebuah scheme adalah nama logis yang dipasangkan dengan sebuah handler (`IAuthenticationHandler`), misalnya `JwtBearerDefaults.AuthenticationScheme` (bernilai `"Bearer"`). Ketika Anda memanggil `AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer()`, Anda mendaftarkan handler yang bertugas membaca header `Authorization: Bearer <token>`, memverifikasi token tersebut, lalu membangun objek `ClaimsPrincipal` dan menaruhnya ke `HttpContext.User`.

Satu detail teknis yang krusial di ASP.NET Core adalah perilaku pemetaan klaim bawaan pada pustaka `JwtSecurityTokenHandler` / `JsonWebTokenHandler`. Secara default demi kompatibilitas dengan protokol lama WS-Federation, ASP.NET Core memetakan nama klaim standar OIDC seperti `sub` menjadi URI panjang `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier`, dan `role` menjadi `http://schemas.microsoft.com/ws/2008/06/identity/claims/role`. Akibatnya, kode yang memanggil `user.FindFirstValue("sub")` akan mengembalikan `null` meskipun token JWT aslinya memiliki klaim `"sub"`. Untuk menjaga konsistensi nama klaim OIDC standar lintas layanan, setel `options.MapInboundClaims = false` pada `JwtBearerOptions`, lalu atur `NameClaimType = "sub"` dan `RoleClaimType = "role"` di `TokenValidationParameters`.

Penting juga memahami perilaku handler ketika token tidak ada atau tidak valid. `UseAuthentication()` sendiri tidak langsung menghentikan pipeline saat header `Authorization` kosong; ia hanya membiarkan `HttpContext.User` tetap anonim (`IsAuthenticated == false`). Penolakan dengan status `401 Unauthorized` terjadi ketika `UseAuthorization()` bertemu endpoint yang mewajibkan autentikasi (seperti `.RequireAuthorization()`), atau ketika handler JWT menemukan token yang rusak/kedaluwarsa pada tantangan autentikasi (`ChallengeAsync`). Dengan mendaftarkan `AddProblemDetails()`, respons error `401` dan `403` dapat diformat secara konsisten mengikuti standar [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (RFC 9457) alih-alih body kosong.

### Memilih pendekatan identitas: ASP.NET Core Identity vs stateless JWT vs OAuth 2.0 / OIDC

Saat merancang sistem produksi di .NET 10, arsitek aplikasi sering dihadapkan pada pilihan antara mengelola identitas sendiri dengan ASP.NET Core Identity atau mendelegasikannya ke Identity Provider (IdP) eksternal melalui [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) dan [OIDC](../../../05-lampiran/glosarium.md#oidc). Kedua pendekatan ini memiliki trade-off yang berbeda dan tidak selalu saling meniadakan.

| Aspek | ASP.NET Core Identity (Self-hosted) | OIDC + JWT Bearer (Entra ID / Keycloak) |
|---|---|---|
| Penyimpanan kredensial | Database aplikasi sendiri (`AspNetUsers`, hash password, tabel token) | Terpusat di IdP eksternal (Entra ID, Keycloak); aplikasi hanya sebagai Resource Server |
| Pengalaman pengguna | Login per aplikasi kecuali dibangun server SSO terpisah (OpenIddict/Duende) | [SSO](../../../05-lampiran/glosarium.md#sso) lintas aplikasi perusahaan; pengguna cukup login sekali |
| Dukungan MFA & Passkeys | Tersedia bawaan (TOTP Authenticator, WebAuthn Passkeys di .NET 10) | Dikelola penuh oleh kebijakan Conditional Access di IdP tanpa kode tambahan di API |
| Ketergantungan runtime | Mandiri, hanya butuh database aplikasi | Membutuhkan akses ke metadata JWKS IdP (di-cache secara berkala oleh `JwtBearerHandler`) |
| Cocok untuk | Aplikasi SaaS publik atau portal eksternal yang mendaftarkan user sendiri | Sistem internal korporasi/ERP yang terhubung ke direktori karyawan perusahaan |

Pada kasus **PT Jati Rekaan Furnitama**, karyawan sudah memiliki akun perusahaan. Menyerahkan urusan reset password, kebijakan kompleksitas kata sandi, dan [MFA](../../../05-lampiran/glosarium.md#mfa) ke Microsoft Entra ID di production (serta [Keycloak](../../../05-lampiran/glosarium.md#keycloak) di lingkungan pengembangan lokal) mengurangi permukaan serangan aplikasi ERP secara drastis. Dari sisi kode backend ASP.NET Core, aplikasi bertindak sebagai **OAuth 2.0 Resource Server**: aplikasi cukup memverifikasi token JWT yang diterbitkan IdP melalui `AddJwtBearer(...)` dengan mengonfigurasi `Authority` (misalnya URL realm Keycloak `https://sso.jrf.test/realms/erp` atau tenant Entra ID) dan `Audience` (ID aplikasi API ERP).

Ketika `Authority` dikonfigurasi, `JwtBearerHandler` secara otomatis mengambil dokumen penemuan OIDC (`/.well-known/openid-configuration`) dan kunci publik penandatanganan (`jwks_uri`). Di sini terdapat perbedaan penting dalam algoritma tanda tangan:

- **Asymmetric signing (`RS256` / `ES256`):** Digunakan oleh OIDC IdP seperti Entra ID dan Keycloak. IdP menandatangani JWT dengan *private key* yang tidak pernah keluar dari server IdP, sedangkan API ASP.NET Core memverifikasinya memakai *public key* dari endpoint JWKS. API tidak bisa memalsukan token karena tidak memiliki private key.
- **Symmetric signing (`HS256`):** Menggunakan satu *shared secret key* yang sama untuk menandatangani dan memverifikasi token. Pendekatan ini praktis untuk modul latihan mandiri seperti proyek `Belajar.AuthApi` di folder `kode/` (agar dapat berjalan dan diuji di CI tanpa container Keycloak), atau untuk layanan internal sederhana yang penerbit dan pemverifikasinya berada di batas kepercayaan yang sama. Di production dengan banyak service, `RS256` jauh lebih aman karena kunci verifikasi bersifat publik.

### Mengamankan kredensial: password hashing lambat dan perbandingan constant-time

Apabila aplikasi Anda tetap perlu memverifikasi password secara langsung—misalnya pada layanan penerbit token internal, fitur migrasi akun legacy, atau ASP.NET Core Identity—cara penyimpanan password menentukan apakah kebocoran database akan berujung pada pengambilalihan seluruh akun pengguna.

Mengapa fungsi hash cepat seperti SHA-256 atau MD5 tidak boleh dipakai untuk password? Karena fungsi hash kriptografis umum dirancang secepat mungkin untuk memverifikasi integritas file berukuran besar. Sebuah GPU modern dapat menghitung miliaran hash SHA-256 per detik, sehingga password 8–10 karakter dapat ditebak melalui brute-force dalam hitungan jam. Sebaliknya, password hashing harus **sengaja lambat** dan menggunakan **[salt](../../../05-lampiran/glosarium.md#salt) unik** per pengguna (minimal 16 byte acak dari `RandomNumberGenerator.GetBytes`). Salt memastikan dua pengguna dengan password identik menghasilkan hash berbeda dan menggagalkan serangan *rainbow table*.

Untuk algoritma, standar industri saat ini merekomendasikan dua pilihan:

1. **[Argon2id](../../../05-lampiran/glosarium.md#argon2id):** Pemenang Password Hashing Competition yang bersifat *memory-hard*—tidak hanya lambat secara komputasi CPU, tetapi juga memaksa penggunaan RAM dalam jumlah tertentu (misalnya 19–64 MiB per hash) sehingga sangat mahal untuk diserang menggunakan GPU atau ASIC paralel. Di .NET, Argon2id biasanya diakses lewat paket pihak ketiga tepercaya seperti `Konscious.Security.Cryptography.Argon2` atau integrasi libsodium.
2. **PBKDF2 (`Rfc2898DeriveBytes.Pbkdf2`):** Algoritma berbasis iterasi HMAC yang didukung langsung di pustaka standar .NET (`System.Security.Cryptography`) dan sesuai standar NIST SP 800-132 / FIPS 140-3. `PasswordHasher<TUser>` bawaan ASP.NET Core Identity (versi 3) menggunakan PBKDF2 dengan HMAC-SHA512, salt 128-bit (16 byte), subkey 256-bit (32 byte), dan default **100.000 iterasi** (OWASP merekomendasikan minimal 210.000 iterasi untuk PBKDF2-HMAC-SHA512 atau 600.000 iterasi untuk PBKDF2-HMAC-SHA256 pada konfigurasi baru).

Setelah menghitung ulang hash dari input pengguna memakai salt yang tersimpan, langkah perbandingan byte hash tidak kalah krusial. Membandingkan dua array byte dengan loop biasa atau `SequenceEqual()` akan berhenti seketika saat menemukan byte pertama yang berbeda (*short-circuit*). Perbedaan waktu dalam skala nanodetik hingga mikrodetik ini dapat dimanfaatkan oleh penyerang melalui ratusan ribu percobaan untuk menebak byte demi byte dari nilai rahasia—sebuah celah yang dikenal sebagai **timing side-channel attack**.

Selalu gunakan `CryptographicOperations.FixedTimeEquals(ReadOnlySpan<byte> left, ReadOnlySpan<byte> right)` untuk membandingkan hasil hash, HMAC, atau token rahasia. Fungsi ini memeriksa seluruh byte dari awal hingga akhir dalam waktu konstan (selama panjang kedua span sama), sehingga waktu eksekusi tidak membocorkan posisi ketidakcocokan. Catatan: `PasswordHasher<TUser>.VerifyHashedPassword` di ASP.NET Core Identity sudah menggunakan perbandingan constant-time di balik layar.

### Manajemen sesi stateless: access token berumur pendek, rotasi refresh token, dan reuse detection

Setelah pengguna berhasil login, server menerbitkan sepasang token: **access token** (berformat JWT dengan TTL 15 menit) dan **refresh token** (string acak buram/opaque yang disimpan hash atau catatannya di sisi server). Mengapa tidak cukup menerbitkan satu access token saja? Karena sifat stateless JWT membuatnya tidak dapat dibatalkan di tengah jalan tanpa mengorbankan sifat stateless itu sendiri (yaitu memaksa setiap request mengecek daftar cabut/blacklist di Redis atau database). Dengan membatasi umur access token hanya 15 menit, dampak kebocoran access token menjadi sangat terbatas.

Namun jika pengguna memakai aplikasi ERP selama 8 jam kerja, aplikasi client (SPA atau desktop/mobile) membutuhkan cara memperbarui access token secara senyap tanpa meminta password lagi. Di sinilah **refresh token** berperan, lengkap dengan mekanisme **token rotation** dan **reuse detection** sebagaimana direkomendasikan RFC 9700 (OAuth 2.0 Security Best Current Practice):

```mermaid
sequenceDiagram
    participant C as Client Sah
    participant A as Penyerang
    participant S as AuthService

    C->>S: POST /login (username, password)
    S-->>C: AT1 + RT1 (Family F1)
    Note over A: RT1 dicuri dari jaringan/storage
    A->>S: POST /refresh (RT1)
    S-->>A: AT2 + RT2 (Family F1, RT1 ditandai Used)
    Note over C: Client sah mencoba refresh pakai RT1 lama
    C->>S: POST /refresh (RT1)
    S->>S: Deteksi reuse! Cabut seluruh Family F1
    S-->>C: 401 Unauthorized
    A->>S: GET /me atau POST /refresh (RT2)
    S-->>A: 401 Unauthorized (Family F1 sudah dicabut)
```

Perhatikan bagaimana alur ini bekerja pada level arsitektur:

1. Saat login awal, server membuat satu `FamilyId` unik untuk sesi tersebut dan menerbitkan `RT1` dengan status `Used = false`.
2. Ketika `POST /api/v1/auth/refresh` dipanggil dengan `RT1` yang valid dan belum terpakai, server menandai `RT1` sebagai `Used = true`, lalu menerbitkan pasangan baru (`AT2` dan `RT2`) yang **tetap berada di `FamilyId` yang sama**.
3. Jika suatu saat `RT1` (yang sudah berstatus `Used = true`) dikirim ulang ke endpoint refresh—baik karena penyerang memutar ulang token curian maupun karena client sah memakai token lama setelah penyerang lebih dulu merotasinya—server langsung mendeteksi anomali **token reuse**.
4. Sebagai respons pengamanan, server memasukkan `FamilyId` tersebut ke daftar pencabutan (`_revokedFamilies`). Akibatnya, baik `RT1` maupun `RT2` (token anak yang sempat dipegang penyerang) langsung ditolak dengan `401 Unauthorized`. Pengguna yang sah memang harus login ulang, tetapi sesi penyerang langsung terputus total.

Untuk memastikan mekanisme TTL 15 menit dan rotasi ini teruji tanpa menunggu 15 menit sungguhan atau memakai `Task.Delay` yang rapuh, .NET 8 hingga .NET 10 menyediakan abstraksi `TimeProvider`. Dengan menyuntikkan `TimeProvider` ke `AuthService` dan `JwtBearerOptions.TimeProvider`, kode produksi memakai `TimeProvider.System`, sedangkan integration test dapat menggantinya dengan `MutableTimeProvider` untuk memajukan waktu secara instan dan deterministik.

### Kesiapan MFA, Passkeys (WebAuthn), dan integrasi Microsoft Entra ID / Keycloak

Di lingkungan enterprise modern, mengandalkan password saja tidak lagi memadai untuk melindungi transaksi keuangan dan persediaan barang. **Multi-Factor Authentication (MFA)** menambahkan faktor verifikasi kedua selain sesuatu yang diketahui pengguna (password), misalnya kode TOTP sementara di aplikasi authenticator atau notifikasi push. Lebih jauh lagi, **Passkeys** (berbasis standar FIDO2 / WebAuthn) menggantikan password dengan pasangan kunci kriptografis asimetris yang terikat pada perangkat pengguna (biometrik sidik jari/wajah atau PIN perangkat) dan tahan terhadap serangan *phishing* karena terikat secara kriptografis ke domain asal.

Pada ASP.NET Core 10, aplikasi yang menggunakan **ASP.NET Core Identity** sudah mendapatkan dukungan bawaan untuk autentikasi dua faktor (TOTP) serta dukungan **Passkeys (WebAuthn)** secara native di template Identity terbaru. Namun jika perusahaan seperti **PT Jati Rekaan Furnitama** sudah menggunakan SSO eksternal (Microsoft Entra ID di production atau Keycloak di lokal), pengelolaan MFA dan Passkeys dipusatkan di sisi IdP.

Apa tanggung jawab backend API ASP.NET Core dalam skenario SSO tersebut?

1. **Memastikan kebijakan IdP tercermin di klaim token:** Bila endpoint sensitif (seperti persetujuan transfer dana atau penutupan periode akuntansi) mensyaratkan MFA, API dapat memeriksa klaim `amr` (*Authentication Methods References*, misalnya bernilai `["pwd", "mfa"]`) atau `acr` (*Authentication Context Class Reference*) yang disertakan oleh Entra ID atau Keycloak di dalam payload JWT.
2. **Normalisasi pemetaan klaim OIDC:** Setiap IdP menamai klaim role atau tenant sedikit berbeda. Di Keycloak, role realm sering berada di objek bersarang `realm_access.roles` atau dipetakan lewat Client Mapper ke array `roles`, sementara atribut kustom seperti kode perusahaan dipetakan menjadi `company_code`. Di Entra ID, app role dikirim dalam klaim `roles`, sedangkan identitas pengguna unik yang stabil lintas perubahan email adalah `oid` atau `sub`. Backend API sebaiknya memiliki mapper atau `IClaimsTransformation` yang bersih untuk menormalkan klaim eksternal ini sebelum masuk ke lapisan authorization.

## Praktik

Folder [`kode/`](kode/README.md) berisi solution .NET 10 (`ErpAuth.slnx`) yang mandiri—tidak membutuhkan server Keycloak atau SQL Server eksternal agar dapat dijalankan dan diuji kapan saja di mesin lokal maupun pipeline CI. Proyek ini mendemonstrasikan komponen inti autentikasi untuk ERP **PT Jati Rekaan Furnitama**: hashing password dengan `PasswordHasher<string>`, penerbitan dan validasi JWT HS256 memakai `TimeProvider`, endpoint Minimal API dengan `ProblemDetails`, serta rotasi refresh token lengkap dengan reuse detection.

### Langkah 1 · Memahami struktur project dan dependensi

Susunan file di dalam folder `kode/` mengikuti konvensi proyek ASP.NET Core modern dengan `slnx` (XML solution format) dan memisahkan proyek API (`Belajar.AuthApi`) dari proyek uji (`Belajar.AuthApi.Tests`).

```text
kode/
├── ErpAuth.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.AuthApi/
│       ├── Belajar.AuthApi.csproj
│       ├── AuthService.cs
│       └── Program.cs
└── tests/
    └── Belajar.AuthApi.Tests/
        ├── Belajar.AuthApi.Tests.csproj
        └── AuthIntegrationTests.cs
```

Mari kita periksa file proyek `Belajar.AuthApi.csproj`. Perhatikan bahwa `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` dan `<Nullable>enable</Nullable>` diaktifkan untuk menjaga disiplin keamanan tipe sejak waktu kompilasi, serta versi paket di-pin secara eksplisit.

```xml
<!-- File: src/Belajar.AuthApi/Belajar.AuthApi.csproj -->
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

Paket `Microsoft.AspNetCore.Authentication.JwtBearer` menyediakan middleware dan `JwtBearerHandler` untuk memverifikasi token Bearer pada setiap request HTTP yang masuk.

### Langkah 2 · Merancang `AuthService`: hashing, penerbitan JWT, dan rotasi refresh token

Buka `src/Belajar.AuthApi/AuthService.cs`. Class ini merangkum tiga tanggung jawab inti yang dalam sistem production berskala besar biasanya dipisahkan ke layanan/repository masing-masing atau didelegasikan ke IdP:

1. **Verifikasi password (`VerifyPassword`):** Menggunakan `PasswordHasher<string>` milik ASP.NET Core Identity yang secara internal menerapkan PBKDF2-HMAC-SHA512 dengan salt acak per pengguna dan perbandingan constant-time. Untuk simulasi awal, akun `purchasing.jrf` di-seed saat konstruktor dijalankan.
2. **Penerbitan token (`IssuePair`):** Membaca waktu saat ini dari `_time.GetUtcNow().UtcDateTime`, menetapkan masa berlaku tepat 15 menit, lalu menandatangani token JWT HS256 yang memuat klaim `sub`, `role`, dan `company`. Di saat bersamaan, sebuah refresh token acak dibuat dan dicatat ke `_refreshTokens` dengan `FamilyId` tertentu dan `Used = false`.
3. **Rotasi & reuse detection (`Refresh`):** Memeriksa apakah refresh token terdaftar, apakah keluarganya sudah masuk `_revokedFamilies`, dan apakah token tersebut pernah dipakai sebelumnya (`rec.Used`). Jika `rec.Used` bernilai `true`, seluruh `rec.FamilyId` langsung diblokir di `_revokedFamilies` dan metode mengembalikan `null`.

```csharp
// File: src/Belajar.AuthApi/AuthService.cs
using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace Belajar.AuthApi;

public sealed record AuthClaims(string Sub, string Role, string CompanyCode, long ExpUnix);
public sealed record TokenPair(string AccessToken, string RefreshToken, long ExpiresAtUnix);

public sealed class AuthService
{
    private sealed record RefreshRecord(string Sub, string Role, string CompanyCode, string FamilyId, bool Used);

    private readonly TimeProvider _time;
    private readonly byte[] _signingKey;
    private readonly string _issuer;
    private readonly string _audience;
    private readonly PasswordHasher<string> _passwordHasher = new();
    private readonly ConcurrentDictionary<string, string> _users = new();
    private readonly ConcurrentDictionary<string, RefreshRecord> _refreshTokens = new();
    private readonly ConcurrentDictionary<string, bool> _revokedFamilies = new();

    public AuthService(TimeProvider time, IConfiguration configuration)
    {
        _time = time;
        string secret = configuration["Auth:SigningKey"] ?? "dev-only-jrf-erp-auth-signing-key-32b!";
        _signingKey = Encoding.UTF8.GetBytes(secret);
        _issuer = configuration["Auth:Issuer"] ?? "jrf-erp-auth";
        _audience = configuration["Auth:Audience"] ?? "jrf-erp-api";
        _users["purchasing.jrf"] = _passwordHasher.HashPassword("purchasing.jrf", "JrfSandi!2026");
    }

    public bool VerifyPassword(string username, string password, string storedHash) =>
        _passwordHasher.VerifyHashedPassword(username, storedHash, password) != PasswordVerificationResult.Failed;

    public TokenPair? Login(string username, string password, string role = "StafPurchasing", string companyCode = "JRF")
    {
        if (!_users.TryGetValue(username, out string? stored) || !VerifyPassword(username, password, stored))
            return null;

        string familyId = Guid.NewGuid().ToString("N");
        return IssuePair(username, role, companyCode, familyId);
    }

    public TokenPair? Refresh(string refreshToken)
    {
        if (!_refreshTokens.TryGetValue(refreshToken, out RefreshRecord? rec))
            return null;

        if (_revokedFamilies.ContainsKey(rec.FamilyId))
            return null;

        if (rec.Used)
        {
            _revokedFamilies[rec.FamilyId] = true;
            return null;
        }

        _refreshTokens[refreshToken] = rec with { Used = true };
        return IssuePair(rec.Sub, rec.Role, rec.CompanyCode, rec.FamilyId);
    }

    private TokenPair IssuePair(string sub, string role, string companyCode, string familyId)
    {
        DateTime now = _time.GetUtcNow().UtcDateTime;
        DateTime expires = now.AddMinutes(15);
        long expUnix = new DateTimeOffset(expires, TimeSpan.Zero).ToUnixTimeSeconds();

        var creds = new SigningCredentials(new SymmetricSecurityKey(_signingKey), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: _issuer,
            audience: _audience,
            claims:
            [
                new Claim("sub", sub),
                new Claim("role", role),
                new Claim("company", companyCode),
            ],
            notBefore: now,
            expires: expires,
            signingCredentials: creds);

        string accessToken = new JwtSecurityTokenHandler().WriteToken(token);
        string refresh = Guid.NewGuid().ToString("N");
        _refreshTokens[refresh] = new RefreshRecord(sub, role, companyCode, familyId, false);
        return new TokenPair(accessToken, refresh, expUnix);
    }
}
```

Perhatikan penggunaan `ConcurrentDictionary` agar state in-memory aman terhadap request paralel saat pengujian atau demo, sementara di production data pengguna dan tabel refresh token disimpan di database relasional (atau Redis untuk cache sesi) dengan transaksi atomik agar operasi `if (rec.Used)` dan pembaruan status tidak mengalami race condition.

### Langkah 3 · Mengonfigurasi `JwtBearer`, `TimeProvider`, dan endpoint API

Selanjutnya, `src/Belajar.AuthApi/Program.cs` menyambungkan layanan autentikasi ke pipeline ASP.NET Core. Ada tiga detail konfigurasi yang patut diperhatikan pada blok `AddOptions<JwtBearerOptions>(...)`:

1. **`options.MapInboundClaims = false;`:** Menonaktifkan penerjemahan nama klaim ke URI panjang milik Microsoft agar `user.FindFirstValue("sub")` dan `user.FindFirstValue("role")` cocok persis dengan isi payload JWT.
2. **Injeksi `TimeProvider` via `Configure<IConfiguration, TimeProvider>`:** Dengan mengonfigurasi opsi lewat DI container, `JwtBearerOptions` menerima `TimeProvider` yang sama dengan `AuthService`. Ketika test mengganti `TimeProvider.System` dengan `MutableTimeProvider`, validator JWT otomatis mengikuti jam palsu tersebut.
3. **`ClockSkew = TimeSpan.Zero` dan `LifetimeValidator` eksplisit:** Secara default, pustaka token .NET memberi toleransi selisih jam (*clock skew*) sebesar 5 menit, yang artinya token 15 menit baru benar-benar ditolak setelah menit ke-20. Mengatur `ClockSkew = TimeSpan.Zero` dan memvalidasi batas `notBefore` serta `expires` terhadap `timeProvider.GetUtcNow().UtcDateTime` membuat penolakan kedaluwarsa berjalan presisi.

```csharp
// File: src/Belajar.AuthApi/Program.cs
using System.Security.Claims;
using System.Text;
using Belajar.AuthApi;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration, TimeProvider>((options, config, timeProvider) =>
    {
        string signingKey = config["Auth:SigningKey"] ?? "dev-only-jrf-erp-auth-signing-key-32b!";
        options.MapInboundClaims = false;
        options.TimeProvider = timeProvider;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "jrf-erp-auth",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "jrf-erp-api",
            ValidateLifetime = true,
            LifetimeValidator = (notBefore, expires, _, _) =>
            {
                DateTime now = timeProvider.GetUtcNow().UtcDateTime;
                return (notBefore is null || now >= notBefore.Value)
                    && expires is not null
                    && now < expires.Value;
            },
            ClockSkew = TimeSpan.Zero,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<AuthService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/api/v1/auth/login", (LoginRequest req, AuthService auth) =>
{
    TokenPair? pair = auth.Login(req.Username, req.Password);
    return pair is null
        ? Results.Problem(title: "Kredensial tidak valid", statusCode: 401)
        : Results.Ok(pair);
});

app.MapPost("/api/v1/auth/refresh", (RefreshRequest req, AuthService auth) =>
{
    TokenPair? pair = auth.Refresh(req.RefreshToken);
    return pair is null
        ? Results.Problem(title: "Refresh token tidak valid atau dicabut", statusCode: 401)
        : Results.Ok(pair);
});

app.MapGet("/api/v1/auth/me", (ClaimsPrincipal user) =>
{
    string sub = user.FindFirstValue("sub") ?? string.Empty;
    string role = user.FindFirstValue("role") ?? string.Empty;
    string company = user.FindFirstValue("company") ?? string.Empty;
    long exp = long.TryParse(user.FindFirstValue("exp"), out long e) ? e : 0;
    return Results.Ok(new AuthClaims(sub, role, company, exp));
}).RequireAuthorization();

app.Run();

public sealed record LoginRequest(string Username, string Password);
public sealed record RefreshRequest(string RefreshToken);

public partial class Program;
```

Di bagian paling bawah `Program.cs`, deklarasi `public partial class Program;` sengaja ditambahkan agar proyek test dapat mereferensikan `WebApplicationFactory<Program>`.

### Langkah 4 · Menulis integration test deterministik dengan `WebApplicationFactory` dan `MutableTimeProvider`

Proyek uji `tests/Belajar.AuthApi.Tests/AuthIntegrationTests.cs` membuktikan seluruh siklus hidup autentikasi dalam satu skenario end-to-end menggunakan `WebApplicationFactory<Program>`:

1. Mengakses `GET /api/v1/auth/me` tanpa header `Authorization` menghasilkan `401 Unauthorized`.
2. Login ke `POST /api/v1/auth/login` dengan kredensial `purchasing.jrf` / `JrfSandi!2026` menghasilkan `TokenPair`.
3. Memakai `pair.AccessToken` pada header `Bearer` membuka akses ke `/api/v1/auth/me`.
4. Memajukan `clock.Now` sebanyak 16 menit membuat permintaan berikutnya ke `/api/v1/auth/me` langsung ditolak dengan `401 Unauthorized`.
5. Merotasi `pair.RefreshToken` menghasilkan token baru `rotated`.
6. Mengirim ulang `pair.RefreshToken` (reuse) ditolak dengan `401 Unauthorized`, dan segera setelah itu token anak yang sah (`rotated.RefreshToken`) ikut tertolak dengan `401 Unauthorized` karena seluruh keluarga token sudah dicabut.

```csharp
// File: tests/Belajar.AuthApi.Tests/AuthIntegrationTests.cs
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.AuthApi.Tests;

public sealed class AuthIntegrationTests
{
    private sealed class MutableTimeProvider(DateTimeOffset initial) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = initial;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task LoginMeExpiryDanReuseDetectionBerjalanBenar()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        HttpClient client = factory.CreateClient();

        HttpResponseMessage unauth = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        HttpResponseMessage loginRes = await client.PostAsJsonAsync("/api/v1/auth/login",
            new { username = "purchasing.jrf", password = "JrfSandi!2026" });
        loginRes.EnsureSuccessStatusCode();
        TokenPair pair = (await loginRes.Content.ReadFromJsonAsync<TokenPair>())!;

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", pair.AccessToken);
        HttpResponseMessage meOk = await client.GetAsync("/api/v1/auth/me");
        meOk.EnsureSuccessStatusCode();

        clock.Now = clock.Now.AddMinutes(16);
        HttpResponseMessage meExp = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, meExp.StatusCode);

        HttpResponseMessage ref1 = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = pair.RefreshToken });
        ref1.EnsureSuccessStatusCode();
        TokenPair rotated = (await ref1.Content.ReadFromJsonAsync<TokenPair>())!;

        HttpResponseMessage reuse = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = pair.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);

        HttpResponseMessage revokedChild = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = rotated.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, revokedChild.StatusCode);
    }
}
```

### Menjalankan dan menguji

Jalankan pengujian dari root modul atau langsung dari folder `kode/` menggunakan PowerShell:

```powershell
dotnet test 01-aspnet-core/bagian-3-production-ready/26-authentication/kode/ErpAuth.slnx
```

Atau jalankan skrip verifikasi `uji.ps1` di dalam folder `kode/`:

```powershell
pwsh -NoProfile -File .\01-aspnet-core\bagian-3-production-ready\26-authentication\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.AuthApi -> ...\src\Belajar.AuthApi\bin\Debug\net10.0\Belajar.AuthApi.dll
  Belajar.AuthApi.Tests -> ...\tests\Belajar.AuthApi.Tests\bin\Debug\net10.0\Belajar.AuthApi.Tests.dll
Test run for ...\Belajar.AuthApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 1 s - Belajar.AuthApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

1. **Terapkan prinsip fail-closed pada semua endpoint bisnis:** Alih-alih memasang `.RequireAuthorization()` satu per satu di puluhan endpoint lalu berisiko lupa pada endpoint baru, pasang `FallbackPolicy` pada `AddAuthorizationBuilder()` atau terapkan `.RequireAuthorization()` pada `RouteGroupBuilder` `/api/v1`. Endpoint publik seperti `/api/v1/auth/login`, `/api/v1/auth/refresh`, atau `/healthz` dibuka secara eksplisit dengan `.AllowAnonymous()`.
2. **Pisahkan konfigurasi lokal dan production lewat OIDC `Authority`:** Saat beralih ke integrasi SSO penuh, jangan menulis kode verifikasi JWT manual. Konfigurasikan `Authentication:Schemes:Bearer:Authority` menunjuk ke Keycloak (`http://localhost:8080/realms/erp` saat development dengan `RequireHttpsMetadata = false` khusus di lingkungan lokal) dan ganti ke URL tenant Microsoft Entra ID di production lewat environment variable atau Azure Key Vault.
3. **Lindungi kunci penandatanganan dan kredensial dari source control:** Nilai default seperti `"dev-only-jrf-erp-auth-signing-key-32b!"` hanya boleh dipakai di pengembangan lokal/test. Di production, aplikasi wajib melempar exception saat startup jika `Auth:SigningKey` tidak disuplai dari Azure Key Vault atau secret manager, dan panjang kunci HS256 minimal 256 bit (32 byte acak kriptografis).
4. **Suntikkan `TimeProvider` untuk seluruh logika berbasis waktu:** Jangan memanggil `DateTime.UtcNow` secara langsung di dalam layanan autentikasi. Abstraksi `TimeProvider` bawaan .NET 10 membuat pengujian token kedaluwarsa, grace period, maupun kunci sementara berjalan dalam milidetik tanpa `Thread.Sleep` atau `Task.Delay`.
5. **Nonaktifkan pemetaan klaim legacy (`MapInboundClaims = false`):** Menjaga nama klaim asli standar OIDC (`sub`, `role`, `oid`, `amr`) mencegah kebingungan antar-service dan menyelaraskan struktur klaim dengan ekosistem OAuth 2.0/OIDC modern.

> [!IMPORTANT]
> **Di production:** Aktifkan `Microsoft.AspNetCore.Authentication.JwtBearer` dengan `Authority` menunjuk ke Microsoft Entra ID (atau Keycloak untuk staging lokal), pastikan `RequireHttpsMetadata = true`, validasi `Issuer` dan `Audience` secara ketat, serta aktifkan `AddProblemDetails()` agar seluruh kegagalan autentikasi mengembalikan respons `401 Unauthorized` berformat RFC 9457 tanpa membocorkan stack trace atau detail validasi kriptografis.

## Kesalahan umum (anti-pattern)

### 1. Mempercayai header identitas buatan client

Sebagian tim yang ingin mempercepat integrasi antar-layanan atau memudahkan pengujian di Postman membiarkan API membaca identitas langsung dari header HTTP polos tanpa verifikasi tanda tangan.

```csharp
// Salah: siapa pun dapat memalsukan identitas dengan mengubah header HTTP
app.MapGet("/api/v1/purchase-orders", (HttpRequest request) =>
{
    string userId = request.Headers["X-User-Id"].ToString();
    string company = request.Headers["X-Company-Code"].ToString();
    return Results.Ok(new { userId, company });
});
```

Akibatnya: penyerang atau pengguna internal dengan role rendah dapat mengirim `X-User-Id: director.jrf` dan `X-Company-Code: JRF` untuk menyamar sebagai direktur tanpa pernah login.

```csharp
// Benar: selalu baca identitas dari ClaimsPrincipal hasil verifikasi middleware JWT
app.MapGet("/api/v1/purchase-orders", (ClaimsPrincipal user) =>
{
    string userId = user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Klaim sub tidak ditemukan.");
    string company = user.FindFirstValue("company") ?? string.Empty;
    return Results.Ok(new { userId, company });
}).RequireAuthorization();
```

### 2. Membandingkan hash atau token dengan operator `==` atau `SequenceEqual`

Ketika menulis verifier kustom untuk hash PBKDF2, signature webhook, atau token rahasia, pengembang kerap memakai pembanding byte standar karena terlihat ringkas.

```csharp
// Salah: rentan timing side-channel attack karena berhenti pada byte pertama yang beda
bool IsHashValid(byte[] expectedHash, byte[] actualHash)
{
    return expectedHash.SequenceEqual(actualHash);
}
```

Akibatnya: perbedaan waktu respons dalam skala nanodetik hingga mikrodetik memberi sinyal statistik bagi penyerang untuk menebak nilai hash atau HMAC secara bertahap dari jaringan lokal atau cluster yang sama.

```csharp
// Benar: gunakan perbandingan constant-time bawaan .NET
using System.Security.Cryptography;

bool IsHashValid(ReadOnlySpan<byte> expectedHash, ReadOnlySpan<byte> actualHash)
{
    return CryptographicOperations.FixedTimeEquals(expectedHash, actualHash);
}
```

### 3. Menonaktifkan validasi `Issuer` dan `Audience` pada `JwtBearerOptions`

Saat menghadapi error `401` ketika mengintegrasikan beberapa aplikasi dalam satu tenant Entra ID atau realm Keycloak, godaan tercepat adalah mematikan `ValidateIssuer` atau `ValidateAudience`.

```csharp
// Salah: token untuk aplikasi lain (mis. aplikasi absensi) diterima oleh API ERP
options.TokenValidationParameters = new TokenValidationParameters
{
    ValidateIssuer = false,
    ValidateAudience = false,
    ValidateIssuerSigningKey = true,
};
```

Akibatnya: token sah yang diterbitkan untuk aplikasi lain di tenant yang sama (*confused deputy problem*) dapat dipakai untuk memanggil endpoint sensitif API ERP Anda selama tanda tangan IdP-nya valid.

```csharp
// Benar: ikat token secara spesifik ke penerbit dan audiens API ERP ini
options.TokenValidationParameters = new TokenValidationParameters
{
    ValidateIssuer = true,
    ValidIssuer = config["Auth:Issuer"],
    ValidateAudience = true,
    ValidAudience = config["Auth:Audience"],
    ValidateLifetime = true,
    ValidateIssuerSigningKey = true,
};
```

### 4. Tidak mencabut keluarga refresh token saat pemakaian ulang terdeteksi

Banyak implementasi awal hanya memeriksa apakah refresh token pernah dipakai, lalu menolak request kedua tanpa menindak token terbaru yang mungkin sudah dipegang penyerang.

```csharp
// Salah: token lama ditolak, tetapi token baru hasil rotasi penyerang tetap aktif
if (record.Used)
{
    return null;
}
```

Akibatnya: jika penyerang lebih dulu merotasi `RT1` menjadi `RT2`, lalu client sah mengirim `RT1` dan ditolak, penyerang tetap bisa terus memperpanjang akses memakai `RT2` sampai masa berlaku refresh token berakhir (bisa berminggu-minggu).

```csharp
// Benar: catat FamilyId sebagai dicabut agar token anak (RT2) ikut mati seketika
if (_revokedFamilies.ContainsKey(record.FamilyId))
    return null;

if (record.Used)
{
    _revokedFamilies[record.FamilyId] = true;
    return null;
}
```

> [!WARNING]
> **Jebakan:** Membaca `X-User-Id` atau `companyCode` dari header bebas di production memungkinkan pemalsuan identitas penuh, dan membiarkan `ClockSkew` pada nilai default 5 menit membuat access token berumur 15 menit baru benar-benar kedaluwarsa di menit ke-20. Selalu ambil klaim dari `HttpContext.User` hasil verifikasi JWT dan setel `ClockSkew = TimeSpan.Zero` bila Anda membutuhkan batas kedaluwarsa yang presisi.

## Di dunia nyata

Pada operasional **PT Jati Rekaan Furnitama** di pabrik Jepara dan gudang distribusi Surabaya, autentikasi tidak berdiri sebagai fitur terpisah melainkan menjadi gerbang utama seluruh proses bisnis ERP. Staf purchasing, staf gudang yang memakai terminal web maupun handheld scanner, staf finance, dan auditor masuk melalui Single Sign-On perusahaan menggunakan Microsoft Entra ID di lingkungan production—atau Keycloak saat tim engineering mengembangkan dan menguji fitur di mesin lokal.

Setiap kali permintaan masuk ke API ERP (misalnya saat staf purchasing membuat Purchase Request atau kepala gudang menyetujui penyesuaian stok opname), middleware `JwtBearer` memverifikasi token Bearer dari IdP secara stateless dan mengekstrak klaim `sub`, `role`, serta `company`. Klaim `company` inilah yang memungkinkan grup usaha memisahkan data transaksi antara entitas induk **PT Jati Rekaan Furnitama** (`JRF`) dan anak perusahaan opsional **CV Rotan Rekaan** tanpa memercayai parameter query atau header yang dikirim client. Sementara itu, bila suatu akun karyawan dinonaktifkan di Entra ID atau terjadi pencurian sesi refresh token pada perangkat gudang, access token berumur 15 menit akan segera kedaluwarsa dan mekanisme pencabutan keluarga refresh token mencegah perpanjangan sesi secara sepihak.

## Latihan

Empat latihan berikut tersedia beserta proyek referensi penyelesaiannya di folder `solusi/`. Setiap file solusi dapat dijalankan langsung sebagai file-based C# program di .NET 10 menggunakan `dotnet run`.

1. **[Dasar]** Implementasikan `PasswordHashVerifier` di [`solusi/latihan-1/`](solusi/latihan-1/README.md) untuk membuat hash password dengan `RandomNumberGenerator.GetBytes(16)` dan `Rfc2898DeriveBytes.Pbkdf2` (100.000 iterasi, SHA-256, 32 byte), lalu memverifikasi password benar dan password salah memakai `CryptographicOperations.FixedTimeEquals`.
   - *Kriteria selesai:* Menjalankan `dotnet run .\PasswordHashVerifier.cs` di folder `solusi/latihan-1` selesai tanpa exception dan mencetak `LULUS PasswordHashVerifier`.
2. **[Dasar]** Bangun `JwtExpiryChecker` di [`solusi/latihan-2/`](solusi/latihan-2/README.md) yang memeriksa batas kedaluwarsa access token ber-TTL 15 menit dalam waktu UTC terhadap dua titik uji: menit ke-14 (masih aktif) dan menit ke-16 (kedaluwarsa).
   - *Kriteria selesai:* Menjalankan `dotnet run .\JwtExpiryChecker.cs` di folder `solusi/latihan-2` lulus kedua asersi waktu dan mencetak `LULUS JwtExpiryChecker`.
3. **[Menengah]** Rancang `OidcClaimMapper` di [`solusi/latihan-3/`](solusi/latihan-3/README.md) menggunakan `System.Text.Json.JsonDocument` untuk mengekstrak klaim `sub`, daftar `roles`, dan `company_code` dari payload JSON OIDC khas Keycloak / Entra ID serta melempar exception jika `sub` tidak ada.
   - *Kriteria selesai:* Menjalankan `dotnet run .\OidcClaimMapper.cs` di folder `solusi/latihan-3` memetakan `user-jrf-01`, `SupervisorPurchasing`, serta `JRF` dan mencetak `LULUS OidcClaimMapper`.
4. **[Tantangan]** Implementasikan `RefreshFamilyGuard` di [`solusi/latihan-4/`](solusi/latihan-4/README.md) untuk melacak `usedTokens` dan `revokedFamilies`, sehingga pemakaian ulang token `rt-1` pada keluarga `fam-1` langsung menolak `rt-1` dan mencabut token turunan `rt-2` pada keluarga yang sama.
   - *Kriteria selesai:* Menjalankan `dotnet run .\RefreshFamilyGuard.cs` di folder `solusi/latihan-4` membuktikan pemakaian pertama sukses, reuse ditolak, dan seluruh keluarga token dicabut dengan keluaran `LULUS RefreshFamilyGuard`.

## Ringkasan

- **Authentication vs Authorization:** `UseAuthentication()` membuktikan identitas pemanggil menjadi `ClaimsPrincipal` di `HttpContext.User`, sedangkan `UseAuthorization()` mengecek izinnya sebelum endpoint dijalankan; urutannya di pipeline tidak boleh terbalik.
- **OIDC + `JwtBearer` untuk SSO korporasi:** Mengarahkan `JwtBearerOptions.Authority` ke Keycloak (lokal) atau Microsoft Entra ID (production) memverifikasi JWT secara stateless via JWKS tanpa menyimpan password pengguna di database ERP.
- **Jaga nama klaim standar:** Setel `options.MapInboundClaims = false` dan konfigurasikan `NameClaimType = "sub"` serta `RoleClaimType = "role"` agar klaim OIDC tidak berubah menjadi URI WS-Federation panjang.
- **Password hashing aman:** Gunakan algoritma lambat dengan salt unik per pengguna (Argon2id atau PBKDF2 seperti `PasswordHasher<TUser>`) dan bandingkan hash memakai `CryptographicOperations.FixedTimeEquals` untuk mencegah timing attack.
- **Refresh token rotation & reuse detection:** Beri setiap sesi login sebuah `FamilyId`; jika refresh token yang sudah terpakai dikirim ulang, cabut seluruh `FamilyId` tersebut agar token turunan yang dipegang penyerang ikut mati.
- **Pengujian deterministik:** Suntikkan `TimeProvider` ke layanan penerbit token dan `JwtBearerOptions` agar pengujian TTL 15 menit via `WebApplicationFactory` berjalan cepat dan akurat.

## Referensi resmi

- [Overview of ASP.NET Core authentication](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/)
- [Configure JWT bearer authentication in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/configure-jwt-bearer-authentication)
- [Introduction to Identity on ASP.NET Core (termasuk MFA & Passkeys)](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/identity)
- [RFC 7519 · JSON Web Token (JWT)](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 9457 · Problem Details for HTTP APIs](https://datatracker.ietf.org/doc/html/rfc9457)
- [RFC 9700 · Best Current Practice for OAuth 2.0 Security](https://datatracker.ietf.org/doc/html/rfc9700)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur · Milestone M2 (`M2-F01`)](../../capstone-erp-manufaktur/README.md):

- [x] Middleware `UseAuthentication()` dan `UseAuthorization()` terpasang berurutan dengan `AddProblemDetails()` sehingga request tanpa token atau token kedaluwarsa mengembalikan `401 Unauthorized` berformat RFC 9457.
- [x] Validasi JWT Bearer mengaktifkan `ValidateIssuer`, `ValidateAudience`, `ValidateLifetime`, `ValidateIssuerSigningKey`, `MapInboundClaims = false`, dan `ClockSkew = TimeSpan.Zero`, serta mengekstrak klaim `sub`, `role`, dan `company` dari `ClaimsPrincipal`.
- [x] Mekanisme rotasi refresh token dengan `FamilyId` dan reuse detection teruji secara otomatis menggunakan `TimeProvider` dan `WebApplicationFactory`, dan konfigurasi siap diarahkan ke OIDC Keycloak lokal maupun Microsoft Entra ID di production.

---

← [25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [27 · Authorization](../27-authorization/README.md) →
