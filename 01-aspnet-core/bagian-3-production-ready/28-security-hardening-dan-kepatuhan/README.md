# Modul 28 · Security hardening & kepatuhan

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 26 · Authentication](../26-authentication/README.md), [Modul 27 · Authorization](../27-authorization/README.md)

Di Modul 26 dan 27, Anda sudah memastikan hanya pengguna terautentikasi dengan klaim dan policy yang sah yang boleh masuk ke endpoint ERP **PT Jati Rekaan Furnitama (`JRF`)**. Namun, sistem yang lolos cek autentikasi dan otorisasi belum tentu siap menghadapi trafik production maupun audit kepatuhan. Seorang pengguna Finance yang sah tetap bisa membanjiri endpoint tulis secara tidak sengaja lewat skrip impor yang macet, nomor telepon PIC supplier bisa bocor ke log server atau terindeks polos di database, dan auditor internal tetap akan bertanya siapa yang menaikkan batas kredit toko mebel dari lima puluh juta menjadi tujuh puluh lima juta rupiah pada pukul tiga sore kemarin.

Modul ini menutup celah antara "endpoint berjalan" dan "endpoint siap audit". Anda akan mengonfigurasi lapisan pertahanan HTTP sesuai konteks [OWASP](../../../05-lampiran/glosarium.md#owasp) API Security Top 10 ([CORS](../../../05-lampiran/glosarium.md#cors), [CSRF](../../../05-lampiran/glosarium.md#csrf), dan security headers), menerapkan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per aktor terverifikasi dengan respons `429 Too Many Requests` serta header `Retry-After`, melindungi kontak pribadi PIC customer dan supplier (`M2-F05`) memakai [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) AES-256-GCM dan [blind index](../../../05-lampiran/glosarium.md#blind-index) [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 serta masking log, lalu membangun [audit trail](../../../05-lampiran/glosarium.md#audit-trail) before/after (`M2-F04`) yang mendukung kesiapan kepatuhan UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan batasan [CORS](../../../05-lampiran/glosarium.md#cors), skenario risiko [CSRF](../../../05-lampiran/glosarium.md#csrf), dan fungsi security headers HTTP untuk menekan risiko [XSS](../../../05-lampiran/glosarium.md#xss) serta kebocoran metadata pada API ASP.NET Core.
2. Mengimplementasikan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per aktor berbasis identitas [JWT](../../../05-lampiran/glosarium.md#jwt) (`sub`) yang terverifikasi, mengembalikan status `429 Too Many Requests` dengan format [Problem Details](../../../05-lampiran/glosarium.md#problem-details) dan header `Retry-After`.
3. Membandingkan ASP.NET Core Data Protection API (`IDataProtector`) dengan `AesGcm` 256-bit, lalu mengenkripsi data pribadi kontak PIC dengan nonce 12 byte acak per operasi.
4. Merancang pencarian tepat (exact match) atas kolom terenkripsi menggunakan [blind index](../../../05-lampiran/glosarium.md#blind-index) HMAC-SHA256 berkunci terpisah tanpa membocorkan plaintext maupun nilai index ke URL atau respons API.
5. Menerapkan masking nomor telepon dan email sebelum dicatat ke log atau dikembalikan ke DTO non-khusus, sekaligus memetakan batas antara kontrol teknis dan kewajiban hukum UU PDP.
6. Mencatat [audit trail](../../../05-lampiran/glosarium.md#audit-trail) before/after untuk perubahan data sensitif dan menjelaskan mekanisme pengamanan integritas log audit di production.

## Konsep

### Masalah yang diselesaikan

Pada tahap awal pengembangan ERP **PT Jati Rekaan Furnitama**, tim biasanya berfokus pada fitur bisnis: membuat Purchase Order ke supplier papan jati di Jepara, mengelola data PIC toko mebel di Surabaya, dan mengatur batas kredit pelanggan. Begitu sistem mulai dipakai oleh staf Gudang, Purchasing, dan Finance secara bersamaan, muncul empat persoalan keamanan dan kepatuhan yang tidak bisa ditangani hanya dengan `[Authorize]`:

1. **Penyalahgunaan kuota dan lonjakan request (API4: Unrestricted Resource Consumption).** Tanpa pembatasan laju per pengguna, satu integrasi klien yang salah mengulang request (retry loop) atau akun terkompromi dapat menghabiskan koneksi database dan CPU dalam hitungan detik. Memakai IP sebagai kunci pembatas di jaringan kantor korporasi justru memblokir seluruh staf di balik satu NAT gateway yang sama.
2. **Paparan data pribadi PIC di database dan log.** Nomor ponsel dan email PIC supplier atau pemilik toko mebel termasuk data pribadi spesifik atau umum yang dilindungi UU PDP. Menyimpannya dalam bentuk plaintext di tabel database membuka risiko kebocoran massal saat backup dicuri atau terjadi salah konfigurasi akses baca. Sebaliknya, jika langsung dienkripsi secara acak, aplikasi tidak lagi bisa mencari kontak berdasarkan nomor ponsel lewat query kesetaraan biasa.
3. **Kebocoran PII lewat URL dan observability.** Developer sering membuat endpoint pencarian seperti `GET /api/v1/contacts?phone=081234567890` atau mencetak seluruh objek request ke `ILogger`. Akibatnya, nomor ponsel mentah tercatat permanen di access log reverse proxy, riwayat browser, dan aggregator log.
4. **Ketidakmampuan membuktikan perubahan data master.** Saat batas kredit `CUST-01` mendadak berubah dari `50000000` menjadi `75000000`, log aplikasi biasa yang hanya menulis `"Credit limit updated"` tidak cukup bagi auditor. Sistem harus merekam aktor yang terverifikasi, waktu UTC, nilai sebelum (`Before`), dan nilai sesudah (`After`).

Alur pemrosesan request tulis yang sudah diperkeras di modul ini terlihat pada diagram berikut:

```mermaid
flowchart LR
    REQ["Request Tulis + JWT"] --> AUTH["Verifikasi JWT sub"]
    AUTH -->|"Token invalid"| E401["401 Unauthorized"]
    AUTH -->|"Valid"| RL{"Cek Kuota Per Actor"}
    RL -->|"Kuota habis"| E429["429 ProblemDetails + Retry-After"]
    RL -->|"Lolos"| ENC["AES-256-GCM Nonce 12B + HMAC Blind Index"]
    ENC --> AUD["Catat Audit Trail Before dan After"]
    AUD --> RES["200 OK dengan MaskedPhone"]
```

### Lapisan pertahanan HTTP: CORS, CSRF, dan security headers

Sebelum menyentuh kriptografi dan database, lapisan HTTP API harus memiliki batas permukaan serangan yang jelas. Tiga mekanisme yang paling sering disalahpahami di ASP.NET Core adalah [CORS](../../../05-lampiran/glosarium.md#cors), [CSRF](../../../05-lampiran/glosarium.md#csrf), dan security headers.

**CORS (Cross-Origin Resource Sharing)** adalah kebijakan yang ditegakkan oleh browser berdasarkan Same-Origin Policy. Ketika aplikasi web internal `JRF` di `https://erp.jatirekaan.test` memanggil API di `https://api.jatirekaan.test`, browser terlebih dahulu mengecek header `Access-Control-Allow-Origin` dari server. Penting untuk dipahami bahwa **CORS hanya berlaku di browser**. Alat non-browser seperti `curl`, Postman, Skrip Python, atau penyerang yang menembak endpoint langsung dari server lain tidak tunduk pada header CORS. Karena itu, CORS **bukan** pengganti autentikasi maupun otorisasi, melainkan pengaman agar situs pihak ketiga yang dibuka di tab lain oleh karyawan `JRF` tidak dapat membaca respons API menggunakan sesi browser karyawan tersebut.

Di ASP.NET Core, Anda wajib mendaftarkan origin yang diizinkan secara eksplisit lewat `WithOrigins("https://erp.jatirekaan.test")`. Menggabungkan `AllowAnyOrigin()` dengan `AllowCredentials()` akan ditolak oleh framework saat runtime karena kombinasi tersebut mengizinkan situs mana pun di internet melakukan request lintas origin dengan kredensial pengguna.

**CSRF (Cross-Site Request Forgery)** terjadi ketika browser secara otomatis melampirkan kredensial (seperti cookie sesi) saat situs berbahaya memicu form submit atau `fetch` ke API Anda. Pada API murni yang menggunakan `Authorization: Bearer <jwt>` di header HTTP dan menyimpan token di memori aplikasi frontend (bukan di cookie), browser tidak pernah mengirimkan header `Authorization` secara otomatis pada request lintas situs, sehingga risiko CSRF klasik jauh berkurang. Namun, begitu aplikasi memakai autentikasi berbasis **cookie** (misalnya pola BFF / Backend-for-Frontend atau Razor Pages internal), proteksi anti-forgery (`IAntiforgery`) serta atribut cookie `SameSite=Lax` atau `SameSite=Strict`, `HttpOnly`, dan `Secure` menjadi wajib.

**Security headers** melengkapi pertahanan di sisi klien dan transport:

- `X-Content-Type-Options: nosniff` mencegah browser menebak-nebak MIME type (MIME sniffing) yang bisa mengubah file unggahan teks menjadi skrip yang dieksekusi sebagai JavaScript.
- `X-Frame-Options: DENY` (atau directive `frame-ancestors 'none'` pada Content-Security-Policy) mencegah halaman atau respons error API disematkan ke dalam `<iframe>` tersembunyi untuk serangan clickjacking.
- `Strict-Transport-Security` ([HSTS](../../../05-lampiran/glosarium.md#hsts)) menginstruksikan browser agar selalu memakai HTTPS untuk domain terkait selama periode `max-age` tertentu, menutup celah downgrade ke HTTP polos di jaringan publik.
- `Content-Security-Policy` (CSP) membatasi sumber skrip yang boleh dijalankan jika API sesekali mengembalikan halaman HTML, sehingga memperkecil dampak [XSS](../../../05-lampiran/glosarium.md#xss).

### Rate limiting per aktor dan header Retry-After

**Rate limiting** membatasi jumlah request yang boleh diproses dalam rentang waktu tertentu agar layanan tetap stabil dan adil bagi semua pengguna. ASP.NET Core menyediakan middleware bawaan `AddRateLimiter` (`Microsoft.AspNetCore.RateLimiting`) sejak .NET 7 dengan empat algoritma utama:

| Algoritma | Cara kerja singkat | Kelebihan | Kekurangan |
|---|---|---|---|
| Fixed window | Menghitung request dalam jendela waktu tetap, misalnya per 60 detik | Sederhana, alokasi memori sangat kecil | Rentan lonjakan ganda di perbatasan jendela (akhir detik 59 dan awal detik 01) |
| Sliding window | Membagi jendela menjadi beberapa segmen dan menggesernya | Meratakan lonjakan di perbatasan jendela | Sedikit lebih mahal secara komputasi dan state |
| Token bucket | Mengisi token secara berkala hingga batas maksimum; tiap request mengambil token | Mengizinkan burst pendek yang wajar sambil menjaga rata-rata jangka panjang | Perlu penyesuaian parameter `TokenLimit` dan `ReplenishmentPeriod` |
| Concurrency | Membatasi jumlah request yang sedang berjalan bersamaan | Melindungi resource lambat seperti generator PDF atau query berat | Tidak membatasi total request per menit jika tiap request selesai sangat cepat |

Pada project latihan di folder `kode/`, `SecurityHardeningService` mengimplementasikan fixed-window counter per aktor secara eksplisit menggunakan `TimeProvider`. Pendekatan ini dipilih agar Anda bisa melihat langsung mekanisme partisi bucket, perhitungan sisa detik `Retry-After`, serta pengujian deterministik tanpa menunggu jam dinding nyata.

Ada dua aturan krusial dalam merancang rate limiter API yang aman:

1. **Partisi berdasarkan identitas yang terverifikasi, bukan header mentah.** Pada endpoint terautentikasi, kunci partisi harus diambil dari klaim `sub` pada [JWT](../../../05-lampiran/glosarium.md#jwt) yang sudah diverifikasi signature-nya (`User.FindFirstValue("sub")`). Jangan pernah mengambil identitas aktor dari header kustom seperti `X-Actor-Sub` atau mengambil `X-Forwarded-For` secara mentah tanpa konfigurasi `ForwardedHeadersMiddleware` dengan daftar `KnownProxies` atau `KnownNetworks` yang tepercaya. Jika header mentah dipercaya, penyerang cukup mengganti nilai header di setiap request untuk mendapatkan kuota tak terbatas.
2. **Sertakan header `Retry-After` dan body Problem Details pada status `429`.** Mengembalikan HTTP `429 Too Many Requests` tanpa memberitahu klien kapan boleh mencoba lagi membuat SDK klien yang agresif langsung mengulang request dalam hitungan milidetik. Dengan menghitung selisih detik menuju awal jendela berikutnya (`((win + 1) * 60L) - nowSec`) dan menuliskannya ke `http.Response.Headers.RetryAfter`, klien yang patuh dapat menunda retry secara teratur.

Selain itu, perhatikan batas arsitektural rate limiter in-memory: state `ConcurrentDictionary` hanya berlaku untuk **satu instance proses aplikasi**. Jika API `JRF` di-scale out menjadi tiga container di balik load balancer, masing-masing container akan memiliki kuota sendiri sehingga batas efektif menjadi tiga kali lipat. Di lingkungan multi-instance production, simpan state rate limiter di Redis backplane atau terapkan pembatasan lapisan tepi di API gateway seperti YARP, Azure API Management, atau Envoy.

### Enkripsi data pribadi PIC: Data Protection API vs AES-256-GCM

Untuk melindungi kolom sensitif seperti nomor ponsel dan alamat email PIC supplier, developer .NET memiliki dua pilihan utama: ASP.NET Core Data Protection API (`IDataProtector`) atau primitif kriptografi tingkat rendah seperti `AesGcm`.

**Data Protection API (`IDataProtector`)** dirancang khusus untuk aplikasi ASP.NET Core. Keunggulan utamanya adalah manajemen siklus hidup kunci otomatis: framework membuat key ring, merotasi kunci setiap 90 hari secara default, menyematkan ID kunci di payload terenkripsi sehingga ciphertext lama tetap bisa didekripsi setelah rotasi, dan mendukung penyimpanan key ring di Azure Blob Storage dengan perlindungan Azure Key Vault. Namun, `IDataProtector` menggunakan format biner internal ASP.NET Core sehingga sulit dibaca langsung oleh layanan non-.NET (misalnya skrip analitik Python atau service Java/Go) dan ukurannya sedikit lebih besar karena membawa metadata key ring dan purpose string.

**AES-256-GCM (`System.Security.Cryptography.AesGcm`)** adalah mode [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) (AEAD) standar industri yang memberikan kerahasiaan sekaligus integritas data dalam satu operasi. Tidak seperti mode lama seperti AES-CBC yang memerlukan HMAC terpisah untuk mencegah serangan padding oracle, AES-GCM menghasilkan **authentication tag** (16 byte) yang otomatis memverifikasi bahwa ciphertext tidak diubah oleh siapa pun sebelum didekripsi.

Agar `AesGcm` aman, tiga komponen berikut harus dikelola dengan disiplin:

- **Key (32 byte / 256-bit):** dimuat dari Secret Manager saat development atau Key Vault / environment variable yang aman di production, tidak pernah di-hardcode di kode sumber.
- **Nonce (12 byte / 96-bit):** wajib dibangkitkan secara acak kriptografis (`RandomNumberGenerator.GetBytes(12)`) pada **setiap** pemanggilan enkripsi. Pada AES-GCM, memakai nonce yang sama dua kali dengan kunci yang sama menghancurkan kerahasiaan sekaligus integritas seluruh pesan yang memakai nonce tersebut.
- **Layout penyimpanan:** karena nonce dan tag bukan rahasia, keduanya digabung bersama ciphertext (`nonce [12B] + tag [16B] + cipher [NB]`) lalu di-encode ke Base64 sebelum disimpan ke kolom database.

### Pencarian terenkripsi dengan blind index HMAC-SHA256

Begitu nomor ponsel PIC dienkripsi dengan `AesGcm` dan nonce acak, dua panggilan `EncryptAesGcm("081234567890")` selalu menghasilkan string Base64 yang berbeda. Itu bagus untuk kerahasiaan karena pengamat database tidak bisa melihat apakah dua supplier memiliki nomor PIC yang sama. Namun, hal ini memunculkan masalah praktis: bagaimana aplikasi melayani pencarian `Cari kontak berdasarkan nomor HP` tanpa men-download dan mendekripsi seluruh isi tabel ke memori aplikasi?

Solusinya adalah pola **blind index**. Di samping kolom terenkripsi `PhoneEncrypted`, kita menyimpan kolom tambahan `BlindIndex` yang berisi hasil **HMAC-SHA256** dari nilai plaintext memakai kunci rahasia kedua yang terpisah dari kunci AES.

Kenapa harus **HMAC-SHA256 berkunci**, bukan SHA-256 polos? Nomor ponsel Indonesia memiliki ruang kemungkinan yang sangat terbatas (sekitar sepuluh digit setelah awalan `08`). Jika Anda hanya menggunakan `SHA256(phone)` tanpa kunci rahasia, penyerang yang berhasil mencuri dump tabel database bisa membuat rainbow table seluruh nomor ponsel Indonesia dalam hitungan jam dan mencocokkannya dengan hash di database. Dengan HMAC-SHA256 yang memakai kunci rahasia 32 byte di server, penyerang yang hanya memiliki isi database tidak dapat menghitung ulang hash tanpa memiliki kunci HMAC tersebut.

Ada empat trade-off dan aturan penting saat menggunakan blind index:

1. **Hanya mendukung pencarian kesetaraan (exact match).** HMAC bersifat deterministik untuk input yang persis sama, tetapi tidak menjaga urutan maupun substring. Anda tidak bisa menjalankan query `LIKE '%7890'` atau rentang `>` pada kolom blind index.
2. **Normalisasi input sebelum hashing.** Pastikan format input diseragamkan (misalnya menghapus spasi, tanda hubung, dan menyamakan awalan `+628...` menjadi `08...`) sebelum menghitung blind index maupun mengenkripsi, agar pencarian tidak gagal karena beda format penulisan.
3. **Pisahkan kunci AES dan kunci HMAC.** Jika kunci enkripsi AES perlu dirotasi, indeks pencarian tidak langsung rusak jika kunci HMAC dikelola terpisah, dan kebocoran salah satu kunci tidak otomatis membongkar fungsi kunci lainnya.
4. **Jangan pernah membocorkan `BlindIndex` ke klien atau PII ke query string.** Di `Program.cs`, endpoint pencarian menggunakan `POST /api/v1/contacts/search` dengan JSON body `{ "phone": "..." }`, bukan `GET /api/v1/contacts/search?phone=...`. Alasannya, query string URL hampir selalu tercatat secara penuh di access log web server, CDN, dan browser history, sedangkan body JSON lebih mudah dikecualikan dari logging. Selain itu, respons API hanya mengembalikan `PicName` dan `MaskedPhone`, tidak pernah menyertakan `BlindIndex` ataupun `PhoneEncrypted`.

### Masking data pribadi di log dan kepatuhan UU PDP

Enkripsi di database tidak ada gunanya jika data mentah tetap tercecer di file log teks atau di layar operator yang tidak berhak melihat nomor lengkap. Teknik **masking** mengganti bagian tengah data sensitif dengan karakter bintang sebelum data ditulis ke `ILogger`, tabel audit, atau DTO respons standar. Nomor `081234567890` ditampilkan sebagai `0812****7890`, sehingga staf gudang masih bisa memverifikasi empat digit awal dan akhir tanpa memiliki akses ke nomor penuh.

Pada konteks **UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)** di Indonesia, penting untuk bersikap jujur terhadap batasan rekayasa perangkat lunak. Menerapkan AES-256-GCM, HMAC blind index, masking log, dan audit trail adalah **kontrol teknis** yang kuat untuk memenuhi kewajiban keamanan pemrosesan data pribadi (mencegah akses dan pengungkapan tidak sah). Namun, **kepatuhan penuh terhadap UU PDP tidak selesai hanya lewat kode kriptografi**. Organisasi seperti **PT Jati Rekaan Furnitama** tetap wajib meninjau aspek hukum dan tata kelola bersama tim legal atau Data Protection Officer (DPO), antara lain: menentukan dasar pemrosesan data yang sah, menetapkan jadwal retensi dan penghapusan data PIC setelah kontrak supplier berakhir, menyediakan mekanisme pemenuhan hak subjek data (hak akses, perbaikan, dan penghapusan), serta prosedur notifikasi insiden kebocoran data dalam batas waktu yang diatur undang-undang.

### Audit trail before/after (`M2-F04`) dan integritas jejak audit

Fitur `M2-F04` pada capstone menuntut sistem ERP dapat menjawab pertanyaan auditor: *siapa* yang mengubah data master atau transaksi penting, *kapan* perubahan itu terjadi dalam waktu UTC, dan *apa* nilai sebelum serta sesudahnya. Mengandalkan log teks biasa sangat rapuh karena formatnya tidak terstruktur, sulit di-query per `EntityId`, dan mudah terhapus oleh rotasi file log.

Di `SecurityHardeningService`, setiap aksi sensitif (pendaftaran kontak PIC dan pembaruan batas kredit customer) memanggil `AppendAudit(actorSub, entityId, beforeVal, afterVal)` di dalam blok sinkronisasi agar nomor urut `Seq` bertambah secara berurutan dan waktu dicatat melalui `TimeProvider.GetUtcNow()`. Dalam implementasi database relasional (seperti EF Core dengan PostgreSQL atau SQL Server pada capstone), pencatatan baris bisnis dan penyisipan baris `AuditLogs` wajib berada dalam **satu transaksi database yang sama** sehingga tidak mungkin batas kredit berubah tanpa jejak audit, atau sebaliknya.

Bagaimana dengan **integritas jangka panjang** agar catatan audit tidak bisa dimodifikasi diam-diam oleh pihak internal yang memiliki akses admin database? Menyimpan tabel audit yang bisa di-`UPDATE` atau `DELETE` saja jelas tidak cukup. Sebagian sistem menambahkan kolom `PreviousHash` dan `CurrentHash` (hash chain / rantai hash berurutan dari entri 1 hingga entri N). Namun, hash chain internal database saja masih memiliki dua titik lemah: penyerang dengan hak akses penuh ke database tetap bisa **menulis ulang seluruh rantai hash dari awal** (full-chain rewrite) atau **memotong baris-baris terakhir** (tail truncation) tanpa mematahkan konsistensi hash antarbaris yang tersisa. Untuk menutup celah tersebut di production, jejak audit harus diperkuat dengan **WORM storage** (Write-Once-Read-Many, misalnya Azure Immutable Blob Storage atau S3 Object Lock) atau mempublikasikan **signed checkpoint anchor** secara berkala ke penyimpanan eksternal yang terpisah dari kredensial database utama.

## Praktik

Pada bagian ini kita membedah implementasi nyata di folder [`kode/`](kode/README.md) (`ErpSecurity.slnx`). Proyek ini ditulis di atas .NET 10 dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` agar seluruh peringatan nullability atau kriptografi langsung menghentikan build.

### Langkah 1 · Memahami struktur proyek dan dependency

Struktur folder proyek `kode/` terdiri dari satu proyek API dan satu proyek integration test:

```text
kode/
├── ErpSecurity.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.SecurityApi/
│       ├── Belajar.SecurityApi.csproj
│       ├── Program.cs
│       └── SecurityHardeningService.cs
└── tests/
    └── Belajar.SecurityApi.Tests/
        ├── Belajar.SecurityApi.Tests.csproj
        └── SecurityIntegrationTests.cs
```

Buka file proyek `Belajar.SecurityApi.csproj` untuk melihat paket yang dipakai:

```xml
<!-- File: kode/src/Belajar.SecurityApi/Belajar.SecurityApi.csproj -->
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

Paket `Microsoft.AspNetCore.Authentication.JwtBearer` (`10.0.16`) menangani validasi token Bearer secara resmi di pipeline middleware ASP.NET Core, sedangkan `Microsoft.Bcl.Cryptography` (`11.0.1`) menyediakan API kriptografi modern yang konsisten lintas target .NET.

### Langkah 2 · Mengonfigurasi autentikasi JWT dan Problem Details di `Program.cs`

Langkah pertama di `Program.cs` adalah mengonfigurasi validasi JWT secara ketat sebelum mendaftarkan service keamanan dan middleware:

```csharp
// File: kode/src/Belajar.SecurityApi/Program.cs
using System.Security.Claims;
using System.Text;
using Belajar.SecurityApi;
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
            ValidIssuer = config["Auth:Issuer"] ?? "erp-security-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<SecurityHardeningService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();
```

Perhatikan beberapa detail penting di konfigurasi ini:

- **Fail-fast pada kunci penandatangan:** aplikasi menolak start jika `Auth:SigningKey` kosong atau panjangnya kurang dari 32 byte (256-bit) untuk HMAC-SHA256.
- **`options.MapInboundClaims = false;`:** mencegah ASP.NET Core mengubah nama klaim standar OIDC seperti `sub` menjadi URI panjang XML `http://schemas.xmlsoap.org/...`, sehingga `user.FindFirstValue("sub")` selalu bekerja konsisten.
- **`AddProblemDetails()`:** memastikan error HTTP seperti `429 Too Many Requests` dikembalikan dalam format standar RFC 9457 (`application/problem+json`).

### Langkah 3 · Membangun `SecurityHardeningService`: kunci, AES-256-GCM, dan blind index

Di `SecurityHardeningService.cs`, kunci enkripsi AES dan kunci blind index HMAC dibaca terpisah dari `IConfiguration` saat konstruksi dan divalidasi panjangnya tepat 32 byte:

```csharp
// File: kode/src/Belajar.SecurityApi/SecurityHardeningService.cs
    public SecurityHardeningService(TimeProvider time, IConfiguration configuration)
    {
        _time = time;
        _aesKey = DecodeKey(configuration["Security:AesKeyBase64"], "Security:AesKeyBase64");
        _hmacKey = DecodeKey(configuration["Security:HmacKeyBase64"], "Security:HmacKeyBase64");
    }

    private static byte[] DecodeKey(string? base64, string name)
    {
        if (string.IsNullOrWhiteSpace(base64))
        {
            throw new InvalidOperationException($"Konfigurasi {name} wajib diisi dari Secret Manager / environment.");
        }
        byte[] key = Convert.FromBase64String(base64);
        if (key.Length != 32)
        {
            throw new InvalidOperationException($"Konfigurasi {name} harus tepat 32 byte (256-bit).");
        }
        return key;
    }
```

Selanjutnya, fungsi `EncryptAesGcm`, `DecryptAesGcm`, `ComputeBlindIndex`, dan `MaskPhone` menangani perlindungan data pribadi PIC:

```csharp
// File: kode/src/Belajar.SecurityApi/SecurityHardeningService.cs
    public string EncryptAesGcm(string plaintext)
    {
        byte[] nonce = RandomNumberGenerator.GetBytes(12);
        byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
        byte[] cipher = new byte[plainBytes.Length];
        byte[] tag = new byte[16];
        using var aes = new AesGcm(_aesKey, 16);
        aes.Encrypt(nonce, plainBytes, cipher, tag);
        byte[] combined = new byte[12 + 16 + cipher.Length];
        Buffer.BlockCopy(nonce, 0, combined, 0, 12);
        Buffer.BlockCopy(tag, 0, combined, 12, 16);
        Buffer.BlockCopy(cipher, 0, combined, 28, cipher.Length);
        return Convert.ToBase64String(combined);
    }

    public string DecryptAesGcm(string encoded)
    {
        byte[] combined = Convert.FromBase64String(encoded);
        byte[] nonce = combined[..12];
        byte[] tag = combined[12..28];
        byte[] cipher = combined[28..];
        byte[] plain = new byte[cipher.Length];
        using var aes = new AesGcm(_aesKey, 16);
        aes.Decrypt(nonce, cipher, tag, plain);
        return Encoding.UTF8.GetString(plain);
    }

    public string ComputeBlindIndex(string phone)
    {
        using var hmac = new HMACSHA256(_hmacKey);
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(phone)));
    }

    public static string MaskPhone(string phone) =>
        phone.Length <= 8 ? "****" : $"{phone[..4]}****{phone[^4..]}";
```

Saat `DecryptAesGcm` dijalankan, jika ada satu bit saja yang berubah pada `nonce`, `tag`, atau `cipher` (atau jika didekripsi dengan kunci yang salah), `aes.Decrypt(...)` langsung melempar `AuthenticationTagMismatchException` alih-alih mengembalikan data rusak.

### Langkah 4 · Menambahkan rate limiter per aktor dan audit trail before/after

Masih di `SecurityHardeningService.cs`, method `TryConsumeWrite` melacak jumlah request tulis per `actorSub` dalam jendela satu menit menggunakan `TimeProvider` yang dapat disuntikkan saat pengujian:

```csharp
// File: kode/src/Belajar.SecurityApi/SecurityHardeningService.cs
    public (bool Allowed, long RetryAfterSec) TryConsumeWrite(string actorSub, int limitPerMinute = 3)
    {
        long nowSec = _time.GetUtcNow().ToUnixTimeSeconds();
        long win = nowSec / 60L;
        WindowCounter c = _buckets.GetOrAdd(actorSub, _ => new WindowCounter());
        lock (c)
        {
            if (c.WindowMinute != win)
            {
                c.WindowMinute = win;
                c.Count = 0;
            }
            if (c.Count >= limitPerMinute)
            {
                long retry = Math.Max(1L, ((win + 1) * 60L) - nowSec);
                return (false, retry);
            }
            c.Count++;
            return (true, 0L);
        }
    }
```

Ketika batas `limitPerMinute` tercapai, `TryConsumeWrite` mengembalikan `(false, retry)` dengan nilai minimal 1 detik. Sedangkan untuk penyimpanan kontak, pembaruan batas kredit, dan pencatatan audit, alurnya berjalan seperti berikut:

```csharp
// File: kode/src/Belajar.SecurityApi/SecurityHardeningService.cs
    public StoredContact RegisterContact(string actorSub, string picName, string phone)
    {
        string encrypted = EncryptAesGcm(phone);
        string idx = ComputeBlindIndex(phone);
        string masked = MaskPhone(phone);
        var rec = new StoredContact(picName, encrypted, masked, idx);
        _contacts[idx] = rec;
        AppendAudit(actorSub, idx, "-", $"PIC:{picName}:{masked}");
        return rec;
    }

    public StoredContact? FindByPhone(string phone) =>
        _contacts.TryGetValue(ComputeBlindIndex(phone), out var rec) ? rec : null;

    public decimal UpdateCreditLimit(string actorSub, string customerId, decimal newLimit)
    {
        decimal before = _creditLimits.GetValueOrDefault(customerId, 0m);
        _creditLimits[customerId] = newLimit;
        AppendAudit(actorSub, customerId, before.ToString("0"), newLimit.ToString("0"));
        return newLimit;
    }

    private void AppendAudit(string actorSub, string entityId, string beforeVal, string afterVal)
    {
        lock (_auditLock)
        {
            _audits.Add(new AuditRecord(_audits.Count + 1L, actorSub, entityId, beforeVal, afterVal, _time.GetUtcNow()));
        }
    }
```

Perhatikan bahwa bahkan saat mendaftarkan kontak baru (`RegisterContact`), entri audit yang tercatat tidak menyimpan nomor HP mentah, melainkan `idx` sebagai `EntityId` dan `masked` (`PIC:Pak Hendra:0812****7890`) sebagai `AfterVal`. Dengan demikian, membaca daftar audit tidak membocorkan nomor ponsel asli PIC.

### Langkah 5 · Mengekspos endpoint aman di `Program.cs`

Di bagian bawah `Program.cs`, seluruh endpoint diproteksi dengan `.RequireAuthorization()`, membaca identitas aktor dari klaim JWT `sub`, membatasi payload respons agar hanya mengembalikan data termasking, dan memakai `POST` untuk pencarian PII:

```csharp
// File: kode/src/Belajar.SecurityApi/Program.cs
static string ReadVerifiedActorSub(ClaimsPrincipal user) =>
    user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Claim sub tidak ditemukan.");

app.MapPost("/api/v1/contacts", (ContactRequest req, ClaimsPrincipal user, HttpContext http, SecurityHardeningService svc) =>
{
    string actor = ReadVerifiedActorSub(user);
    var (allowed, retryAfter) = svc.TryConsumeWrite(actor);
    if (!allowed)
    {
        http.Response.Headers.RetryAfter = retryAfter.ToString();
        return Results.Problem(title: "Terlalu banyak permintaan", statusCode: 429);
    }
    StoredContact stored = svc.RegisterContact(actor, req.PicName, req.Phone);
    // Jangan kembalikan BlindIndex ke client; cukup PicName dan MaskedPhone.
    return Results.Ok(new { stored.PicName, stored.MaskedPhone });
}).RequireAuthorization();

// Gunakan POST dengan JSON body (bukan GET query string) agar PII nomor HP tidak tercatat di URL/access log.
app.MapPost("/api/v1/contacts/search", (ContactSearchRequest req, SecurityHardeningService svc) =>
{
    StoredContact? found = svc.FindByPhone(req.Phone);
    return found is null ? Results.NotFound() : Results.Ok(new { found.PicName, found.MaskedPhone });
}).RequireAuthorization();

app.MapPut("/api/v1/customers/{id}/credit-limit", (string id, CreditLimitRequest req, ClaimsPrincipal user, SecurityHardeningService svc) =>
{
    string actor = ReadVerifiedActorSub(user);
    return Results.Ok(new { customerId = id, creditLimit = svc.UpdateCreditLimit(actor, id, req.NewLimit) });
}).RequireAuthorization();

app.MapGet("/api/v1/audit", (SecurityHardeningService svc) => Results.Ok(svc.GetAudits()))
    .RequireAuthorization();
```

### Langkah 6 · Menguji alur keamanan dengan `WebApplicationFactory`

Pengujian integrasi di `SecurityIntegrationTests.cs` membuktikan seluruh kontrak keamanan berjalan end-to-end melalui pipeline HTTP nyata (tanpa mem-bypass middleware JWT):

```csharp
// File: kode/tests/Belajar.SecurityApi.Tests/SecurityIntegrationTests.cs
    [Fact]
    public async Task EnkripsiNonceUnikBlindIndexAuditDiffDanRateLimit429()
    {
        var svc = _factory.Services.GetRequiredService<SecurityHardeningService>();
        string c1 = svc.EncryptAesGcm("081234567890");
        string c2 = svc.EncryptAesGcm("081234567890");
        Assert.NotEqual(c1, c2);
        Assert.Equal("081234567890", svc.DecryptAesGcm(c1));

        // Request tanpa JWT harus ditolak 401
        HttpClient anon = _factory.CreateClient();
        HttpResponseMessage unauth = await anon.PostAsJsonAsync("/api/v1/contacts", new { picName = "Anon", phone = "081234567890" });
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        HttpClient client = CreateAuthenticatedClient("rate-actor-1");

        for (int i = 0; i < 3; i++)
        {
            HttpResponseMessage res = await client.PostAsJsonAsync("/api/v1/contacts", new { picName = "Pak Hendra", phone = "081234567890" });
            res.EnsureSuccessStatusCode();
            string createdJson = await res.Content.ReadAsStringAsync();
            Assert.DoesNotContain("blindIndex", createdJson, StringComparison.OrdinalIgnoreCase);
        }

        // Memalsukan header X-Actor-Sub tidak boleh membypass rate limit aktor pada JWT
        var spoofed = new HttpRequestMessage(HttpMethod.Post, "/api/v1/contacts")
        {
            Content = JsonContent.Create(new { picName = "Pak Hendra", phone = "081234567890" })
        };
        spoofed.Headers.Add("X-Actor-Sub", "aktor-palsu-lain");
        HttpResponseMessage res429 = await client.SendAsync(spoofed);
        Assert.Equal(HttpStatusCode.TooManyRequests, res429.StatusCode);
        Assert.True(res429.Headers.Contains("Retry-After"));

        HttpResponseMessage search = await client.PostAsJsonAsync("/api/v1/contacts/search", new { phone = "081234567890" });
        search.EnsureSuccessStatusCode();
        string searchJson = await search.Content.ReadAsStringAsync();
        Assert.Contains("0812****7890", searchJson);
        Assert.DoesNotContain("081234567890", searchJson);

        await client.PutAsJsonAsync("/api/v1/customers/CUST-01/credit-limit", new { newLimit = 75_000_000m });
        List<AuditRecord> audits = (await client.GetFromJsonAsync<List<AuditRecord>>("/api/v1/audit"))!;
        Assert.Contains(audits, a => a.ActorSub == "rate-actor-1" && a.EntityId == "CUST-01" && a.BeforeVal == "50000000" && a.AfterVal == "75000000");
    }
```

Perhatikan bagaimana skenario pengujian secara eksplisit mencoba memalsukan header `X-Actor-Sub: aktor-palsu-lain` setelah tiga request pertama menghabiskan kuota `rate-actor-1`. Karena server hanya membaca `sub` dari JWT yang sah, request keempat tetap ditolak dengan `429 Too Many Requests` beserta header `Retry-After`.

### Menjalankan dan menguji

Jalankan suite pengujian dari root direktori modul memakai PowerShell:

```powershell
dotnet test kode\ErpSecurity.slnx -c Release
```

Atau jalankan skrip verifikasi yang tersedia di folder `kode/`:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.SecurityApi -> ...\Belajar.SecurityApi.dll
  Belajar.SecurityApi.Tests -> ...\Belajar.SecurityApi.Tests.dll
Test run for ...\Belajar.SecurityApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 837 ms - Belajar.SecurityApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

- **Pisahkan kunci enkripsi dan kunci blind index, serta muat dari secret store:** Jangan pernah menaruh kunci AES, kunci HMAC, atau signing key JWT di `appsettings.json` yang masuk ke Git. Gunakan `dotnet user-secrets` saat pengembangan lokal dan Azure Key Vault (atau AWS KMS / HashiCorp Vault) di production. Memisahkan kunci AES dan kunci HMAC memastikan rotasi atau kompromi satu kunci tidak otomatis meruntuhkan mekanisme lainnya.
- **Jangan log objek DTO atau request body yang mengandung PII secara utuh:** Konfigurasikan redaction atau terapkan masking eksplisit (`0812****7890`) sebelum memanggil `ILogger`. Pastikan juga akses log di reverse proxy atau API gateway tidak mencatat parameter sensitif.
- **Standarkan respons penolakan keamanan dengan Problem Details:** Baik penolakan `401`, `403`, maupun `429` sebaiknya mengembalikan `application/problem+json` tanpa membocorkan stack trace, nama tabel, atau detail kunci internal ke pemanggil eksternal.
- **Gunakan backplane terdistribusi untuk rate limiting multi-instance:** Rate limiter berbasis memori proses (`ConcurrentDictionary` atau `AddRateLimiter` bawaan tanpa store eksternal) cocok untuk satu instance. Saat API berjalan di beberapa replica Kubernetes atau container app, pindahkan pembatasan ke Redis atau lapisan API gateway.
- **Terapkan security headers di pipeline atau reverse proxy secara konsisten:** Pastikan header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, dan `Strict-Transport-Security` aktif pada seluruh respons production di belakang terminasi [TLS](../../../05-lampiran/glosarium.md#tls).

> [!IMPORTANT]
> **Di production:** Jangan mengandalkan tabel database yang dapat diubah (`UPDATE`/`DELETE`) sebagai satu-satunya penyimpan audit trail. Kirim salinan atau checkpoint hash audit secara berkala ke penyimpanan WORM (Write-Once-Read-Many) atau layanan log eksternal yang terpisah dari kredensial admin database aplikasi agar jejak audit tetap valid secara forensik.

## Kesalahan umum (anti-pattern)

### 1. Memakai nonce atau IV tetap pada `AesGcm`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
private static readonly byte[] FixedNonce = new byte[12]; // selalu nol!

public string EncryptUnsafe(string plaintext)
{
    byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
    byte[] cipher = new byte[plainBytes.Length];
    byte[] tag = new byte[16];
    using var aes = new AesGcm(_aesKey, 16);
    aes.Encrypt(FixedNonce, plainBytes, cipher, tag);
    return Convert.ToBase64String([.. FixedNonce, .. tag, .. cipher]);
}
```

Akibatnya: dua kontak berbeda yang memiliki nomor sama menghasilkan ciphertext identik, sehingga pengamat database dapat memetakan hubungan tersembunyi. Lebih fatal lagi, pada mode GCM, penggunaan ulang `(key, nonce)` untuk dua plaintext berbeda memungkinkan penyerang melakukan operasi XOR pada dua ciphertext untuk memulihkan teks asli dan bahkan memalsukan authentication tag.

```csharp
// File: kode/src/Belajar.SecurityApi/SecurityHardeningService.cs (benar)
    public string EncryptAesGcm(string plaintext)
    {
        byte[] nonce = RandomNumberGenerator.GetBytes(12);
        byte[] plainBytes = Encoding.UTF8.GetBytes(plaintext);
        byte[] cipher = new byte[plainBytes.Length];
        byte[] tag = new byte[16];
        using var aes = new AesGcm(_aesKey, 16);
        aes.Encrypt(nonce, plainBytes, cipher, tag);
        byte[] combined = new byte[12 + 16 + cipher.Length];
        Buffer.BlockCopy(nonce, 0, combined, 0, 12);
        Buffer.BlockCopy(tag, 0, combined, 12, 16);
        Buffer.BlockCopy(cipher, 0, combined, 28, cipher.Length);
        return Convert.ToBase64String(combined);
    }
```

### 2. Mengambil identitas rate limiter dari header yang bisa dipalsukan dan mengabaikan `Retry-After`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/api/v1/contacts", (HttpContext http, SecurityHardeningService svc) =>
{
    string actor = http.Request.Headers["X-Actor-Sub"].FirstOrDefault() ?? "anon";
    var (allowed, _) = svc.TryConsumeWrite(actor);
    if (!allowed)
    {
        return Results.StatusCode(429); // tanpa Retry-After dan tanpa ProblemDetails
    }
    return Results.Ok();
});
```

Akibatnya: siapa pun yang mengirim header `X-Actor-Sub` acak pada tiap request dapat mem-bypass pembatasan kuota sepenuhnya. Selain itu, respons `429` kosong tanpa `Retry-After` memicu klien otomatis mengulang request terus-menerus dan memperparah beban CPU.

```csharp
// File: kode/src/Belajar.SecurityApi/Program.cs (benar)
app.MapPost("/api/v1/contacts", (ContactRequest req, ClaimsPrincipal user, HttpContext http, SecurityHardeningService svc) =>
{
    string actor = ReadVerifiedActorSub(user);
    var (allowed, retryAfter) = svc.TryConsumeWrite(actor);
    if (!allowed)
    {
        http.Response.Headers.RetryAfter = retryAfter.ToString();
        return Results.Problem(title: "Terlalu banyak permintaan", statusCode: 429);
    }
    StoredContact stored = svc.RegisterContact(actor, req.PicName, req.Phone);
    return Results.Ok(new { stored.PicName, stored.MaskedPhone });
}).RequireAuthorization();
```

### 3. Mengirim PII lewat query string `GET` dan mengembalikan `BlindIndex` ke klien

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapGet("/api/v1/contacts/search", (string phone, SecurityHardeningService svc) =>
{
    StoredContact? found = svc.FindByPhone(phone);
    return found is null ? Results.NotFound() : Results.Ok(found); // membocorkan BlindIndex & PhoneEncrypted
});
```

Akibatnya: nomor ponsel mentah `081234567890` terekam di access log Nginx/IIS, log load balancer, dan riwayat browser. Mengembalikan objek `StoredContact` mentah juga membocorkan `BlindIndex` dan ciphertext terenkripsi yang seharusnya hanya hidup di dalam lapisan server.

```csharp
// File: kode/src/Belajar.SecurityApi/Program.cs (benar)
app.MapPost("/api/v1/contacts/search", (ContactSearchRequest req, SecurityHardeningService svc) =>
{
    StoredContact? found = svc.FindByPhone(req.Phone);
    return found is null ? Results.NotFound() : Results.Ok(new { found.PicName, found.MaskedPhone });
}).RequireAuthorization();
```

### 4. Kombinasi CORS wildcard dengan kredensial dan audit log tanpa nilai `Before`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowCredentials()));
```

Akibatnya: ASP.NET Core langsung melempar `InvalidOperationException` saat startup karena spesifikasi CORS melarang wildcard `*` bersama `Access-Control-Allow-Credentials: true`. Demikian pula pada audit trail, mencatat perubahan batas kredit tanpa `BeforeVal` membuat tim Finance tidak bisa merekonstruksi nilai awal saat terjadi sengketa persetujuan kredit.

```csharp
// Pseudo-code, contoh konfigurasi CORS yang benar
builder.Services.AddCors(options =>
    options.AddPolicy("ErpFrontend", policy =>
        policy.WithOrigins("https://erp.jatirekaan.test")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()));
```

> [!WARNING]
> **Jebakan:** Banyak tim mengira memasang konfigurasi CORS yang ketat sudah membuat API kebal dari akses luar. Faktanya, CORS hanya mengatur izin di browser pengguna; penyerang tetap bisa memanggil endpoint Anda langsung lewat `curl` atau skrip server-side. Selalu tegakkan autentikasi JWT, otorisasi, dan rate limiting di sisi server.

## Di dunia nyata

Pada operasional harian **PT Jati Rekaan Furnitama (`JRF`)**, staf Purchasing rutin mendaftarkan kontak PIC supplier kayu jati di Jepara dan pemilik toko mebel di Surabaya ke modul Master Data. Ketika ada masalah pengiriman bahan baku, tim gudang hanya perlu melihat nama PIC dan nomor yang disamarkan (`0812****7890`) di layar monitoring, sementara nomor penuh hanya dibuka oleh staf berwenang melalui endpoint khusus yang diaudit. Jika staf Finance melakukan penyesuaian batas kredit pelanggan proyek hotel dari `Rp50.000.000` menjadi `Rp75.000.000`, `AuditRecord` menyimpan identitas akun JWT (`actorSub`), waktu UTC, dan selisih nilai sebelum dan sesudah secara persisten.

Di sisi lain, ketika aplikasi kasir atau portal pengadaan internal `JRF` mengalami bug pengulangan request otomatis, rate limiter per aktor langsung memutus banjir request dengan `429` dan header `Retry-After` sebelum koneksi database habis. Untuk audit tahunan dan kesiapan UU PDP, kontrol teknis ini dipadukan tim IT dan legal `JRF` dengan kebijakan retensi data supplier tidak aktif, mekanisme penghapusan data pribadi atas permintaan pemilik data, serta penyimpanan salinan audit log ke storage immutable di cloud.

## Latihan

Empat latihan berikut tersedia beserta proyek verifikasi mandirinya di folder `solusi/`. Jalankan masing-masing solusi untuk membandingkan implementasi Anda:

1. **[Dasar]** Implementasikan `PicContactCipher` (`solusi/latihan-1/PicContactCipher.cs`) menggunakan `AesGcm` dengan kunci 32 byte dan nonce 12 byte acak per pemanggilan enkripsi, lalu buktikan bahwa dua kali enkripsi terhadap nomor HP yang sama menghasilkan ciphertext Base64 yang berbeda.
   - *Kriteria selesai:* perintah `dotnet run .\PicContactCipher.cs` di folder `solusi/latihan-1/` berjalan tanpa error dan mencetak `LULUS PicContactCipher`.
2. **[Dasar]** Implementasikan `ContactLogMasker` (`solusi/latihan-2/ContactLogMasker.cs`) untuk menyensor nomor HP (`081234567890` menjadi `0812****7890`) dan email (`hendra@jati.co.id` menjadi `he***@jati.co.id`) sebelum dicatat ke log aplikasi (`M2-F05`).
   - *Kriteria selesai:* perintah `dotnet run .\ContactLogMasker.cs` di folder `solusi/latihan-2/` lulus seluruh asersi dan mencetak `LULUS ContactLogMasker`.
3. **[Menengah]** Buat `AuditDiffRecorder` (`solusi/latihan-3/AuditDiffRecorder.cs`) yang merekam pasangan `Actor`, `Before`, dan `After` dalam format string numerik presisi utuh ketika batas kredit berubah dari `50_000_000m` menjadi `75_000_000m` (`M2-F04`).
   - *Kriteria selesai:* perintah `dotnet run .\AuditDiffRecorder.cs` di folder `solusi/latihan-3/` memvalidasi jumlah entri serta nilai `Before` (`50000000`) dan `After` (`75000000`), lalu mencetak `LULUS AuditDiffRecorder`.
4. **[Tantangan]** Implementasikan `UserWriteRateLimiter` (`solusi/latihan-4/UserWriteRateLimiter.cs`) yang mengizinkan dua request tulis pertama dengan status `200`, lalu menolak request ketiga dengan status `429` dan `RetryAfter` `60` detik.
   - *Kriteria selesai:* perintah `dotnet run .\UserWriteRateLimiter.cs` di folder `solusi/latihan-4/` lulus verifikasi kuota dan mencetak `LULUS UserWriteRateLimiter`.

## Ringkasan

- **CORS, CSRF, dan security headers** memperkuat batas pertahanan di sisi browser dan HTTP, tetapi tidak pernah menggantikan validasi token dan otorisasi di sisi server karena klien non-browser mengabaikan CORS.
- **Rate limiting per aktor** wajib memakai identitas `sub` dari JWT yang sudah diverifikasi (bukan header mentah yang mudah dipalsukan) dan mengembalikan `429 Too Many Requests` dengan `ProblemDetails` serta header `Retry-After`.
- **AES-256-GCM dengan nonce 12 byte acak** menjaga kerahasiaan sekaligus integritas data pribadi PIC, sedangkan `IDataProtector` cocok bila Anda ingin rotasi key ring otomatis di ekosistem ASP.NET Core murni.
- **Blind index HMAC-SHA256** memungkinkan pencarian exact match atas kolom terenkripsi tanpa membocorkan plaintext, asalkan memakai kunci terpisah, pencarian dikirim lewat body JSON (`POST`), dan nilai index tidak dikembalikan ke klien.
- **Masking log dan audit trail before/after (`M2-F04`, `M2-F05`)** adalah kontrol teknis inti untuk keterlacakan dan privasi, yang harus dilengkapi WORM/signed checkpoint untuk anti-tamper serta kajian legal untuk kepatuhan penuh UU PDP.

## Referensi resmi

- [ASP.NET Core Rate Limiting Middleware](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit)
- [ASP.NET Core Data Protection Overview](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/introduction)
- [Enable Cross-Origin Requests (CORS) in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/cors)
- [Prevent Cross-Site Request Forgery (XSRF/CSRF) Attacks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery)
- [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)
- [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur · Milestone M2](../../capstone-erp-manufaktur/README.md):

- [ ] Seluruh endpoint tulis ERP di milestone `M2` menerapkan rate limiting per aktor JWT (`429` + `Retry-After` + `ProblemDetails`) serta konfigurasi CORS eksplisit dan security headers.
- [ ] Kontak PIC customer dan supplier (`M2-F05`) dienkripsi dengan AES-256-GCM (nonce acak) dan dicari via blind index HMAC-SHA256 berkunci terpisah, dengan masking di log dan DTO.
- [ ] Perubahan data master dan batas kredit mencatat audit trail before/after (`M2-F04`) secara atomik dalam transaksi yang sama beserta rencana penyimpanan immutable di production.

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
