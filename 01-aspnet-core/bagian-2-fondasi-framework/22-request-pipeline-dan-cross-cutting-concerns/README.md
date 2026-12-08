<!-- status:draft -->
# Modul 22 · Request pipeline & cross-cutting concerns

> **Track:** ASP.NET Core (C#) · **Bagian II:** Fondasi framework · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md)

API ERP PT Jati Rekaan Furnitama sudah memvalidasi input dan mengembalikan error yang seragam. Yang belum ada adalah cara menjawab pertanyaan operasional: request mana yang gagal, apa saja yang terjadi selama request itu, dan siapa yang mengubah data. Di modul ini Anda menyusun request pipeline yang menjawab ketiganya tanpa menyalin kode yang sama ke setiap endpoint.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan urutan eksekusi middleware, termasuk middleware yang ditambahkan otomatis oleh `WebApplication`, dan membuktikannya dengan test.
2. Membuat custom middleware yang aman terhadap lifetime dependency dan terhadap response yang dibersihkan oleh exception handler.
3. Membuat endpoint filter untuk Minimal API dan action filter untuk controller MVC, serta memilih kapan memakai filter atau middleware.
4. Mengonfigurasi structured logging dengan `ILogger` dan Serilog, lalu memeriksa property log di test.
5. Menerapkan correlation ID `X-Correlation-Id` dengan validasi terhadap nilai dari client dan meneruskannya ke log, error, dan audit.
6. Mengonfigurasi request logging yang tidak membocorkan data sensitif dan policy CORS yang eksplisit.

## Konsep

### Masalah yang diselesaikan

Seorang staf purchasing melapor, "Tadi pagi saya gagal menyimpan purchase request." Di server ada ribuan baris log dari banyak pengguna yang bercampur. Tanpa penanda per request, Anda menebak berdasarkan jam. Tanpa field terstruktur, Anda mencari teks dengan harapan formatnya konsisten. Lalu auditor bertanya request mana yang mengubah status work order `WO-0007`.

Kebutuhan seperti penanda request, logging, penanganan error, pemeriksaan header, dan CORS disebut [cross-cutting concern](../../../05-lampiran/glosarium.md#cross-cutting-concern): urusan yang memotong hampir semua fitur tetapi bukan bagian dari aturan bisnis fitur mana pun. Kalau ditulis di setiap handler, satu handler pasti terlewat. Tempat yang tepat adalah pipeline yang dilewati semua request.

### Request pipeline dan middleware

[Request pipeline](../../../05-lampiran/glosarium.md#request-pipeline) adalah rantai komponen yang dilalui request sebelum sampai ke handler, dan dilalui lagi dalam arah terbalik saat response keluar. Setiap komponennya disebut [middleware](../../../05-lampiran/glosarium.md#middleware). Middleware menerima `HttpContext` dan delegate `next`. Ia bisa bekerja sebelum `next`, bekerja sesudahnya, atau tidak memanggil `next` sama sekali. Yang terakhir disebut [short-circuit](../../../05-lampiran/glosarium.md#pipeline-short-circuit): request berhenti di situ.

```mermaid
flowchart LR
    C[Client] --> K[Correlation ID]
    K --> L[Request logging]
    L --> E[Exception handler]
    E --> S[Status code pages]
    S --> R[CORS]
    R --> F[Endpoint atau action filter]
    F --> H[Handler]
```

Panah menunjukkan arah request. Response berjalan balik melalui komponen yang sama, sehingga komponen paling luar adalah yang pertama melihat request dan yang terakhir melihat hasilnya.

### Urutan itu penting

Urutan pemanggilan `app.Use...()` di `Program.cs` adalah urutan eksekusi. Tidak ada pengurutan otomatis berdasarkan jenis middleware. Posisi yang salah jarang menimbulkan error saat startup; gejalanya baru terlihat sebagai log tanpa konteks, header yang hilang, atau preflight yang gagal.

| Posisi | Middleware | Alasan |
|---|---|---|
| 1 | Correlation ID (buatan sendiri) | Semua yang berjalan di dalamnya, termasuk log error, mendapat ID |
| 2 | `UseSerilogRequestLogging` | Mengukur durasi dan melihat status akhir, termasuk 500 hasil exception handler |
| 3 | `UseExceptionHandler` | Menangkap exception dari semua komponen di bawahnya, bukan di atasnya |
| 4 | `UseStatusCodePages` | Memberi body pada status error yang masih kosong |
| 5 | `UseCors` | Sebelum authentication dan authorization, agar preflight tidak ditolak karena tanpa kredensial |

`WebApplication` juga menambahkan middleware sendiri yang tidak terlihat di `Program.cs`. Di environment Development, developer exception page dipasang paling depan. `UseRouting` dipasang di awal pipeline bila Anda tidak memanggilnya, dan eksekusi endpoint dipasang di akhir. Akibatnya, middleware pertama Anda sudah bisa mengetahui endpoint yang cocok lewat `context.GetEndpoint()`. Test `WebApplication_SudahMenjalankanRoutingSebelumMiddlewarePertama` di folder `kode/` membuktikannya.

Tiga middleware bawaan perlu perhatian khusus:

- **`UseExceptionHandler`** hanya melindungi komponen sesudahnya. Saat menangkap exception, ia membersihkan response yang belum terkirim, termasuk header yang sudah Anda pasang, lalu memanggil [IExceptionHandler](../../../05-lampiran/glosarium.md#iexceptionhandler).
- **`UseCors`** harus berjalan setelah routing dan sebelum authorization. Bila Anda memakai response caching, `UseCors` juga harus berada sebelumnya.
- **`UseHttpLogging`** adalah middleware bawaan untuk mencatat request dan response. Dokumentasi resmi menganjurkannya di awal pipeline, dan memperingatkan bahwa ia bisa menurunkan performa serta mencatat data pribadi. Risikonya dibahas di bawah.

Nanti setelah modul security, `UseAuthentication` dan `UseAuthorization` masuk sesudah `UseCors`.

### Custom middleware

Ada tiga bentuk. Bentuk inline `app.Use(async (context, next) => ...)` cocok untuk beberapa baris. Bentuk class berbasis konvensi cocok untuk hal yang punya dependency dan perlu diuji: constructor menerima `RequestDelegate next`, dan ada method publik `InvokeAsync(HttpContext context, ...)`.

Hal yang sering menjebak adalah lifetime. Middleware berbasis konvensi dibuat satu kali saat aplikasi dibangun, jadi praktis berperilaku seperti singleton. Service scoped tidak boleh masuk lewat constructor; terima lewat parameter `InvokeAsync`, yang di-resolve dari scope request. Ini kelanjutan dari masalah captive dependency di modul dependency injection.

Bentuk ketiga adalah factory-based middleware yang mengimplementasikan interface `IMiddleware` (`Task InvokeAsync(HttpContext context, RequestDelegate next)`). Karena dibuat ulang per request melalui DI container (`AddTransient` atau `AddScoped`), bentuk ini memeriksa kontraknya saat compile dan aman menerima service scoped lewat constructor, dengan trade-off alokasi object di setiap request dan pendaftaran DI tambahan.

Hal kedua: setelah response mulai terkirim, status dan header tidak bisa diubah. Kalau Anda perlu menambah header di akhir, daftarkan callback `Response.OnStarting` sebelum memanggil `next`. Callback itu berjalan tepat sebelum header dikirim.

Pipeline juga bisa bercabang. `app.Map("/path", ...)` membuat cabang berdasarkan awalan path yang tidak kembali ke jalur utama, sedangkan `app.UseWhen(kondisi, ...)` menjalankan middleware tambahan lalu bergabung lagi bila cabang itu tidak menghentikan request. Pakai seperlunya: setiap cabang menambah jalur yang harus Anda pahami dan uji. Untuk perilaku yang hanya berlaku pada beberapa endpoint, filter atau metadata endpoint biasanya lebih mudah dibaca daripada pemeriksaan path di dalam middleware, karena path berubah saat versi API bertambah dan pemeriksaan teksnya ikut tertinggal tanpa ada error compile.

### Endpoint filter dan action filter

Middleware melihat request mentah. Ia tidak tahu argumen apa yang sudah di-bind untuk handler. Filter bekerja lebih dalam, di sekitar satu handler, setelah model binding.

[Endpoint filter](../../../05-lampiran/glosarium.md#endpoint-filter) adalah filter untuk [Minimal APIs](../../../05-lampiran/glosarium.md#minimal-apis). Ia mengimplementasikan `IEndpointFilter`, menerima `EndpointFilterInvocationContext` yang memuat `HttpContext` dan daftar argumen, dan bisa mengembalikan hasil sendiri tanpa memanggil `next`.

[Action filter](../../../05-lampiran/glosarium.md#action-filter) adalah filter untuk [controller](../../../05-lampiran/glosarium.md#controller) MVC. Ia mengimplementasikan `IAsyncActionFilter` (atau `IActionFilter`, pilih salah satu), dan short-circuit dilakukan dengan mengisi `context.Result`. MVC juga punya authorization, resource, exception, dan result filter dengan tahapnya sendiri. Untuk error, utamakan exception handler middleware; exception filter hanya berguna bila penanganan harus berbeda per action.

| Kebutuhan | Pilihan |
|---|---|
| Berlaku untuk semua request, termasuk 404 | Middleware |
| Perlu argumen yang sudah di-bind, hanya sebagian endpoint Minimal API | Endpoint filter |
| Perlu `ModelState`, argumen action, atau attribute di controller | Action filter |
| Aturan bisnis inti | Service domain, bukan filter |

Urutan filter juga berlapis seperti middleware:

- Endpoint filter dijalankan sesuai urutan pendaftaran sebelum `next`, dan terbalik sesudahnya. Filter pada route group berada di luar filter milik endpoint.
- Action filter secara default mengikuti scope: global, lalu controller, lalu action, kemudian terbalik. Property `Order` dapat mengubahnya.
- Pada controller ber-`[ApiController]`, validasi model yang gagal sudah menjawab 400 sebelum action filter Anda berjalan.

Dua yang pertama dibuktikan oleh `OrderingTests`, yang ketiga oleh test `ApiController_MemvalidasiModelSebelumActionFilterBerjalan`.

### Structured logging dengan ILogger dan Serilog

`ILogger<T>` adalah abstraksi logging bawaan .NET. Kode aplikasi bergantung padanya, sedangkan tujuan dan format log ditentukan di startup. [Structured logging](../../../05-lampiran/glosarium.md#structured-logging) berarti setiap nilai disimpan sebagai property bernama, bukan dilebur menjadi teks. Message template `"Purchase request {PurchaseRequestNumber} dibuat"` menghasilkan teks yang terbaca sekaligus field `PurchaseRequestNumber` yang bisa difilter.

[Serilog](../../../05-lampiran/glosarium.md#serilog) adalah library logging yang menggantikan logging provider bawaan di balik `ILogger`. Yang kita ambil darinya: output JSON, penambahan property (enricher), satu log ringkasan per request, dan [sink](../../../05-lampiran/glosarium.md#log-sink), yaitu tujuan penulisan log seperti konsol atau file.

Konteks yang berlaku untuk banyak baris log bisa ditempelkan dengan dua cara. `ILogger.BeginScope` membuat [log scope](../../../05-lampiran/glosarium.md#log-scope) bawaan. `LogContext.PushProperty` adalah milik Serilog. Dengan `Enrich.FromLogContext`, keduanya menempel pada log yang ditulis selama blok `using`-nya masih terbuka. Akibatnya posisi penting: log ringkasan dari `UseSerilogRequestLogging` ditulis setelah komponen di dalamnya selesai, sehingga konteks yang dibuka di sana, termasuk `Actor` dari filter, tidak ikut. Konteks yang harus muncul di ringkasan dibuka di luarnya. Test `BeginScope_SampaiKeLogRingkasanHanyaBilaDibukaDiLuarRequestLogging` memperlihatkan kedua posisi. Karena itu middleware correlation ID kita berada paling depan; ia memakai `LogContext`.

Satu konsekuensi lain: `AddSerilog` mengganti logger factory, sehingga filter level di bagian `Logging` pada konfigurasi tidak lagi berlaku. Atur level lewat bagian `Serilog:MinimumLevel`.

[Log level](../../../05-lampiran/glosarium.md#log-level) dipakai dengan disiplin: `Information` untuk kejadian bisnis, `Warning` untuk hal janggal yang masih ditangani, `Error` untuk kegagalan yang perlu dilihat manusia, `Debug` untuk detail yang normalnya mati.

### Correlation ID

[Correlation ID](../../../05-lampiran/glosarium.md#correlation-id) adalah penanda yang sama untuk semua catatan milik satu operasi. Client boleh mengirimnya lewat header `X-Correlation-Id`; kalau tidak ada, server membuatnya. Server mengembalikannya di response, menuliskannya di setiap log, menyertakannya di [ProblemDetails](../../../05-lampiran/glosarium.md#problem-details), dan menyimpannya di [audit trail](../../../05-lampiran/glosarium.md#audit-trail). Staf cukup menyebut satu kode.

Correlation ID berbeda dengan [trace ID](../../../05-lampiran/glosarium.md#trace-id). ASP.NET Core sudah membuat trace ID per request dan memahami header standar W3C `traceparent`; log Serilog kita memuatnya sebagai `@tr`. Trace ID adalah bahan [distributed tracing](../../../05-lampiran/glosarium.md#distributed-tracing). Correlation ID adalah penanda yang kontraknya Anda kendalikan: bisa dibuat aplikasi web atau sistem mitra, ditampilkan ke pengguna, dan mencakup beberapa request bila client memang mengirim nilai yang sama.

**Batas kepercayaan.** Header dari client adalah input yang tidak dipercaya. Tanpa pemeriksaan, siapa pun bisa mengirim nilai sepanjang beberapa kilobyte yang digandakan ke setiap baris log, teks yang menyerupai field log, atau karakter yang merusak tampilan. [Log injection](../../../05-lampiran/glosarium.md#log-injection) terjadi ketika input membentuk baris log palsu. Aturan kita:

- Terima hanya satu nilai, panjang 8 sampai 64, berisi huruf, angka, `-`, `_`, dan `.`.
- Nilai yang tidak memenuhi aturan diganti ID baru, bukan membuat request ditolak. Penanda diagnostik tidak layak menggagalkan transaksi.
- Nilai yang ditolak tidak ditulis ke log; cukup panjangnya.
- Jangan memakai correlation ID untuk otorisasi, idempotency, atau sebagai kunci unik. Client bisa mengulang nilai yang sama.

Validasi header tidak menyelesaikan log injection dari sumber lain, misalnya kata kunci pencarian atau nama yang diisi pengguna. Pertahanannya adalah output terstruktur. Test `LogInjection_FormatTeksTerpecahSedangkanJsonTetapSatuBaris` menunjukkan input berisi baris baru memecah format teks `{Message:lj}` menjadi dua baris, sedangkan formatter JSON tetap menghasilkan satu baris karena karakternya di-escape.

### Meneruskan ke panggilan keluar

Correlation ID berguna lintas service hanya bila ikut dikirim saat API Anda memanggil API lain. Di .NET, panggilan keluar dilakukan dengan [HttpClient](../../../05-lampiran/glosarium.md#http-client). `IHttpClientFactory` adalah service yang membuat `HttpClient` dari konfigurasi bernama (named client) dan mengelola umur koneksi di baliknya.

[Delegating handler](../../../05-lampiran/glosarium.md#delegating-handler) adalah class turunan `DelegatingHandler` yang membungkus setiap panggilan keluar, mirip middleware untuk arah sebaliknya. Anda meng-override `SendAsync`, mengubah request, lalu memanggil `base.SendAsync` sebagai pengganti `next`. Contoh ini menambahkan header tetap:

```csharp
// File: tests/Belajar.PipelineApi.Tests/OutboundAndLifetimeTests.cs
public sealed class ClientAppHeaderHandler : DelegatingHandler
{
    protected override Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken cancellationToken)
    {
        request.Headers.Add("X-Client-App", "jati-erp");
        return base.SendAsync(request, cancellationToken); // seperti next pada middleware
    }
}
```

Handler didaftarkan sebagai transient lalu dipasang pada named client. Baris terakhir hanya untuk test, mengganti jaringan dengan server tiruan:

```csharp
// File: tests/Belajar.PipelineApi.Tests/OutboundAndLifetimeTests.cs
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Services.AddTransient<ClientAppHeaderHandler>();
                builder.Services
                    .AddHttpClient("gudang", client => client.BaseAddress = new Uri("https://gudang.test/"))
                    .AddHttpMessageHandler<ClientAppHeaderHandler>()
                    .ConfigurePrimaryHttpMessageHandler(() => server);
            },
            _ => { });
```

Kode pemanggil meminta `IHttpClientFactory` lalu menjalankan `CreateClient("gudang")`.

Ada satu jebakan lifetime. Factory membuat DI scope sendiri untuk rantai handler, terpisah dari scope request. Service scoped yang di-inject ke handler adalah instance lain, bukan milik request yang sedang berjalan. Untuk membaca data request dari dalam handler, daftarkan `AddHttpContextAccessor()` lalu terima `IHttpContextAccessor`, service yang memberi akses ke `HttpContext` yang sedang aktif. Property `HttpContext`-nya `null` bila kode berjalan di luar request, jadi periksa dulu. Detail `HttpClient` seperti timeout, retry, dan typed client dibahas di modul 33.

### Request dan response logging yang aman

Prinsipnya allowlist: tentukan apa yang dicatat, jangan mencatat semua lalu menyaring. Untuk ERP, ringkasan per request cukup berisi method, path tanpa query string, pola route, status, durasi, dan correlation ID.

Hal yang tidak boleh masuk log: password, token, header `Authorization` dan cookie, data pribadi seperti nomor telepon PIC supplier, dan body mentah. Log biasanya disalin ke banyak tempat, disimpan lama, dan dibaca lebih banyak orang daripada database.

Dua jebakan bawaan perlu diketahui:

- Log hosting ASP.NET Core pada level `Information` (kategori `Microsoft.AspNetCore.Hosting.Diagnostics`) memuat URL lengkap termasuk query string. Karena itu kita menaikkan level `Microsoft.AspNetCore` ke `Warning`.
- `HttpLogging` secara default mencatat property dan header, tanpa body. Nilai header di luar daftar yang diizinkan disensor ([log redaction](../../../05-lampiran/glosarium.md#log-redaction)) menjadi `[Redacted]`. Namun `HttpLoggingFields.All` mencatat body apa adanya, termasuk password di dalamnya. Menariknya, `All` tidak mencakup `RequestQuery`; query string baru tercatat bila flag itu ditambahkan sendiri.

Path juga bukan tempat yang aman. ASP.NET Core menambahkan `RequestPath` ke scope setiap log dalam request, dan log ringkasan Serilog juga mencatat `RequestPath` secara default, tanpa query string. Jadi jangan menaruh nomor identitas atau email di segmen URL.

Sebagai pegangan saat menentukan allowlist untuk ERP ini:

| Data | Dicatat? | Alasan |
|---|---|---|
| Method, path tanpa query, pola route, status, durasi | Ya | Cukup untuk menemukan kegagalan dan endpoint lambat |
| Nomor dokumen (PR, WO) | Ya, di log bisnis | Penanda internal yang menghubungkan log dengan transaksi |
| Nama pengguna internal | Ya, bila memang dibutuhkan | Tetap data tentang orang, jadi batasi akses dan retensinya |
| Query string, body, catatan bebas | Tidak secara default | Isinya tidak bisa ditebak dan sering memuat hal sensitif |
| Kontak PIC supplier dan customer | Tidak | Data pribadi (NFR-09 di capstone) |
| Password, token, cookie, connection string | Tidak pernah | Siapa pun yang membaca log bisa memakainya |

Pesan exception juga bisa memuat nilai sensitif, misalnya potongan input atau detail koneksi. Karena exception dicatat lengkap di server, akses ke log harus diperlakukan sebagai akses ke data.

### CORS dasar

[Origin](../../../05-lampiran/glosarium.md#origin) adalah gabungan scheme, host, dan port. Browser menerapkan [same-origin policy](../../../05-lampiran/glosarium.md#same-origin-policy): JavaScript dari satu origin tidak boleh membaca response origin lain. [CORS](../../../05-lampiran/glosarium.md#cors) adalah cara server melonggarkan aturan itu untuk origin tertentu. Aplikasi web ERP di `https://erp.jatirekaan.test` yang memanggil API di host lain membutuhkannya.

Untuk request yang tidak tergolong sederhana, misalnya `POST` berisi JSON atau membawa header khusus, browser lebih dulu mengirim [preflight](../../../05-lampiran/glosarium.md#preflight-request): request `OPTIONS` yang menanyakan apakah method dan header itu diizinkan. Middleware CORS menjawabnya dengan 204. Bila origin tidak diizinkan, jawabannya tetap 204 tetapi tanpa header izin, sehingga browser membatalkan request asli.

CORS bukan otorisasi. Penegaknya browser. `curl`, aplikasi lain, atau script server tidak peduli. Bahkan untuk request yang tidak memicu preflight, server tetap mengeksekusinya dan browser hanya menyembunyikan response-nya. Test `CorsBukanOtorisasi_RequestDariOriginAsingTetapDieksekusiServer` membuktikan data tetap tersimpan.

## Praktik

Kode lengkap ada di [`kode/`](kode/README.md). Kita membangunnya dari folder kosong. Potongan di materi hanya memuat bagian yang perlu dibahas; di setiap langkah, salin file utuh yang ditautkan ke path yang sama di project Anda. Urutannya diatur agar project tetap bisa di-build setelah tiap langkah.

### Langkah 1 · Menyiapkan project

```powershell
mkdir PipelineErp
cd PipelineErp
dotnet new sln -n PipelineErp
dotnet new web -n Belajar.PipelineApi -o src/Belajar.PipelineApi -f net10.0
dotnet new xunit -n Belajar.PipelineApi.Tests -o tests/Belajar.PipelineApi.Tests -f net10.0
dotnet sln PipelineErp.slnx add src/Belajar.PipelineApi tests/Belajar.PipelineApi.Tests
dotnet add src/Belajar.PipelineApi package Serilog.AspNetCore --version 10.0.0
```

Rilis `Serilog.AspNetCore` yang lebih baru (11.0.1) menarik package `Microsoft.Extensions.*` 11.0 lewat dependency-nya, bahkan untuk target `net10.0`. Rilis 10.0.0 selaras dengan .NET 10.

Lalu rapikan hasil template:

- Tambahkan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` di `.csproj` API.
- Ganti isi `.csproj` test dengan [`tests/Belajar.PipelineApi.Tests/Belajar.PipelineApi.Tests.csproj`](kode/tests/Belajar.PipelineApi.Tests/Belajar.PipelineApi.Tests.csproj) (versi package di-pin dan sudah merujuk project API), lalu hapus `UnitTest1.cs`.
- Ganti seluruh isi `src/Belajar.PipelineApi/appsettings.json` dengan konfigurasi berikut.

```json
{
  "Serilog": {
    "MinimumLevel": {
      "Default": "Information",
      "Override": {
        "Microsoft.AspNetCore": "Warning"
      }
    }
  },
  "Cors": {
    "AllowedOrigins": [ "https://erp.jatirekaan.test" ]
  },
  "AllowedHosts": "*"
}
```

Hasil yang diharapkan: `dotnet build .\PipelineErp.slnx` sukses.

### Langkah 2 · Aturan correlation ID

Salin [`Observability/CorrelationId.cs`](kode/src/Belajar.PipelineApi/Observability/CorrelationId.cs).

Validasi ditulis sebagai fungsi kecil yang terpisah dari middleware. `SearchValues` memeriksa sekumpulan karakter secara efisien tanpa regex.

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationId.cs
    // Allowlist: hanya karakter yang aman ditulis ke log, header, dan kolom database.
    private static readonly SearchValues<char> AllowedCharacters = SearchValues.Create(
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.");

    public static bool IsValid(string? value) =>
        value is { Length: >= MinLength and <= MaxLength }
        && !value.AsSpan().ContainsAnyExcept(AllowedCharacters);

    public static string NewId() => Guid.NewGuid().ToString("N");
```

Nilai yang sudah diputuskan disimpan di `CorrelationContext`, sebuah service scoped. Service domain bisa memintanya lewat constructor tanpa mengetahui apa pun tentang HTTP.

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationId.cs
// Scoped: satu instance per request, dibaca oleh audit trail dan ProblemDetails.
public sealed class CorrelationContext
{
    public string CorrelationId { get; private set; } = "";

    public void Set(string correlationId) => CorrelationId = correlationId;
}
```

Hasil yang diharapkan: `dotnet build .\src\Belajar.PipelineApi` sukses.

### Langkah 3 · Custom middleware

Salin [`Observability/CorrelationIdMiddleware.cs`](kode/src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs).

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs
    // Service scoped diterima lewat parameter InvokeAsync, bukan lewat constructor.
    public async Task InvokeAsync(HttpContext httpContext, CorrelationContext correlation)
    {
        var incoming = httpContext.Request.Headers[CorrelationId.HeaderName];
        var accepted = incoming.Count == 1 && CorrelationId.IsValid(incoming[0]);
        var correlationId = accepted ? incoming[0]! : CorrelationId.NewId();

        correlation.Set(correlationId);

        // OnStarting berjalan tepat sebelum header dikirim, jadi header tetap ada
        // walaupun exception handler membersihkan response di tengah jalan.
        httpContext.Response.OnStarting(() =>
        {
            httpContext.Response.Headers[CorrelationId.HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        using (LogContext.PushProperty("CorrelationId", correlationId))
        {
            if (!accepted && incoming.Count > 0)
            {
                // Nilai yang ditolak tidak ditulis ulang ke log, cukup panjangnya.
                LogRejectedCorrelationId(logger, incoming.ToString().Length);
            }

            await next(httpContext);
        }
    }
```

`LogContext` mengikuti alur async, jadi property itu menempel pada semua log selama `await next` berlangsung dan hilang saat blok `using` selesai. Request lain yang berjalan bersamaan tidak terpengaruh.

Hasil yang diharapkan: build sukses. Middleware belum berjalan karena belum didaftarkan.

### Langkah 4 · Serilog dan log ringkasan request

Salin [`Observability/LoggingSetup.cs`](kode/src/Belajar.PipelineApi/Observability/LoggingSetup.cs).

```csharp
// File: src/Belajar.PipelineApi/Observability/LoggingSetup.cs
        builder.Services.AddSerilog(
            (services, logger) => logger
                .ReadFrom.Configuration(builder.Configuration)
                .ReadFrom.Services(services) // mengambil ILogEventSink dari DI (dipakai test)
                .Enrich.FromLogContext()
                .Enrich.WithProperty("Application", "jati-pipeline-api")
                .WriteTo.Console(new RenderedCompactJsonFormatter()),
            // Logger static Log.Logger tidak disentuh, sehingga tiap host test terisolasi.
            preserveStaticLogger: true);
```

Level minimum dibaca dari bagian `Serilog` di `appsettings.json` (Langkah 1), sehingga bisa diubah per environment tanpa build ulang.

Override untuk `Microsoft.AspNetCore` mematikan log per request bawaan framework, yang akan menduplikasi log ringkasan kita dan membawa query string. Pesan start dan stop aplikasi tetap tampil karena kategorinya `Microsoft.Hosting.Lifetime`.

`Enrich.FromLogContext` wajib ada; tanpanya property dari `LogContext` tidak muncul. Log ditulis ke stdout sebagai JSON satu baris per kejadian, bentuk yang bisa dikumpulkan platform container tanpa konfigurasi file di dalam aplikasi.

Selanjutnya satu log ringkasan per request:

```csharp
// File: src/Belajar.PipelineApi/Observability/LoggingSetup.cs
        app.UseSerilogRequestLogging(options =>
        {
            // Wajib karena preserveStaticLogger: true membiarkan Log.Logger tetap SilentLogger.
            options.Logger = app.Services.GetRequiredService<Serilog.ILogger>();
            options.MessageTemplate =
                "HTTP {RequestMethod} {RoutePattern} menjawab {StatusCode} dalam {Elapsed:0.0} ms";

            // Ini hanya MENAMBAH property. Serilog sendiri sudah mencatat RequestMethod,
            // RequestPath (tanpa query string), StatusCode, dan Elapsed. Header dan body tidak.
            options.EnrichDiagnosticContext = (diagnostics, httpContext) =>
                diagnostics.Set("RoutePattern", FindRoutePattern(httpContext));
            // ...
        });
```

Baris `options.Logger = ...` penting ketika Anda memilih `preserveStaticLogger: true`. Tanpa itu, middleware request logging Serilog otomatis memakai static `Serilog.Log.Logger`, yang masih menunjuk ke `SilentLogger` sehingga seluruh log ringkasan HTTP hilang diam-diam tanpa error. `EnrichDiagnosticContext` memberi Anda diagnostic context, yaitu penampung property tambahan untuk log ringkasan request yang sedang berjalan. Ia tidak membatasi apa yang dicatat: `RequestPath` mentah tetap ikut, baik dari Serilog maupun dari scope request milik ASP.NET Core. Jadi perlindungan yang bisa diandalkan adalah tidak menaruh data sensitif di path.

Pola route (`/api/v1/purchase-requests/{number}`) lebih berguna daripada path mentah untuk pengelompokan. Ada satu detail: setelah exception handler bekerja, endpoint di `HttpContext` sudah dikosongkan, sehingga endpoint asli diambil dari `IExceptionHandlerFeature`.

```csharp
// File: src/Belajar.PipelineApi/Observability/LoggingSetup.cs
        // Setelah exception handler bekerja, endpoint asli hanya tersisa di feature ini.
        var endpoint = httpContext.Features.Get<IExceptionHandlerFeature>()?.Endpoint
            ?? httpContext.GetEndpoint();

        return (endpoint as RouteEndpoint)?.RoutePattern.RawText ?? "(tanpa route)";
```

`GetLevel` di file yang sama menaikkan level ke `Error` untuk status 500 ke atas dan menurunkan `/health` yang sukses ke `Debug`, sehingga tidak tampil pada konfigurasi default.

Hasil yang diharapkan: build sukses.

### Langkah 5 · Exception handler yang mencatat sendiri

Salin [`ErrorHandling/FallbackExceptionHandler.cs`](kode/src/Belajar.PipelineApi/ErrorHandling/FallbackExceptionHandler.cs).

Sejak ASP.NET Core 10, bila `IExceptionHandler.TryHandleAsync` mengembalikan `true`, middleware tidak lagi merekam diagnostik exception itu secara default: tidak ada log `UnhandledException` dari framework. Handler yang hanya menulis response akan membuat error hilang dari log.

```csharp
// File: src/Belajar.PipelineApi/ErrorHandling/FallbackExceptionHandler.cs
        // Sejak .NET 10, exception yang ditangani IExceptionHandler tidak lagi
        // dicatat otomatis oleh middleware. Kita wajib mencatatnya sendiri.
        LogUnhandledException(logger, exception);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;
```

Perilaku lama bisa dikembalikan lewat `ExceptionHandlerOptions.SuppressDiagnosticsCallback`. Log di atas memuat detail exception, sedangkan response ke client hanya berisi pesan umum dan `correlationId`. ID itu ditambahkan untuk semua ProblemDetails lewat `CustomizeProblemDetails` di `Program.cs`.

Tidak semua exception adalah salah server. Di environment Development, Minimal API melempar `BadHttpRequestException` saat body tidak bisa dibaca (`RouteHandlerOptions.ThrowOnBadRequest`), sedangkan di environment lain ia langsung menjawab 400. Handler yang menimpa semuanya dengan 500 akan menyalahkan server atas JSON rusak, tepat di laptop Anda. Periksa kasus ini lebih dulu dan pertahankan statusnya:

```csharp
// File: src/Belajar.PipelineApi/ErrorHandling/FallbackExceptionHandler.cs
        if (exception is BadHttpRequestException badRequest)
        {
            LogBadRequest(logger, badRequest.StatusCode);
            httpContext.Response.StatusCode = badRequest.StatusCode;
            // ...
            return true;
        }
```

Test `BodyJsonRusak_Dijawab400BukanErrorServer` menjalankan kasus ini di kedua environment.

Kedua jalur mengembalikan `true`, apa pun hasil `TryWriteAsync`. Method itu menghasilkan `false` bila header `Accept` client tidak mencakup JSON, misalnya `text/html`. Meneruskan `false` dari jalur 500 membuat middleware mencatat exception yang sama untuk kedua kalinya. Batasnya: pada kasus itu response dari handler ini tidak memiliki body, sehingga correlation ID hanya ada di header `X-Correlation-Id`. Test `Exception_DenganAcceptBukanJson_TetapTercatatSatuKali` memeriksanya.

Hasil yang diharapkan: build sukses.

### Langkah 6 · Endpoint filter pada Minimal API

Salin [`Filters/ActorHeader.cs`](kode/src/Belajar.PipelineApi/Filters/ActorHeader.cs), yang berisi aturan nama pengguna dan `ActorContext`, serta [`Filters/RequireActorEndpointFilter.cs`](kode/src/Belajar.PipelineApi/Filters/RequireActorEndpointFilter.cs).

Capstone M1 belum punya login, jadi identitas approver sementara datang dari header `X-Demo-User`. Setiap operasi tulis harus memilikinya. Ini kandidat filter: hanya sebagian endpoint yang membutuhkannya.

```csharp
// File: src/Belajar.PipelineApi/Filters/RequireActorEndpointFilter.cs
public sealed class RequireActorEndpointFilter(ActorContext actor) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        if (!ActorHeader.TryRead(context.HttpContext.Request.Headers, out var userName))
        {
            // Short-circuit: next tidak dipanggil, handler tidak pernah berjalan.
            return TypedResults.Problem(
                title: ActorHeader.ErrorTitle,
                statusCode: StatusCodes.Status400BadRequest);
        }

        actor.Set(userName);

        using (LogContext.PushProperty("Actor", userName))
        {
            return await next(context);
        }
    }
}
```

Filter ini nanti dipasang dengan `.AddEndpointFilter<RequireActorEndpointFilter>()` pada `MapPost` di Langkah 7. Endpoint baca tidak memakainya. `ActorContext` yang scoped bisa diterima lewat constructor karena endpoint filter bertipe class dibuat dengan service milik request.

Ingat bahwa header ini bukan autentikasi. Siapa pun bisa mengaku sebagai `budi.santoso`. Ia hanya penampung sementara agar audit punya field pengguna sampai modul security menggantinya dengan claim dari token.

Hasil yang diharapkan: build sukses.

### Langkah 7 · Domain, audit, dan endpoint

Salin [`Domain/AuditTrail.cs`](kode/src/Belajar.PipelineApi/Domain/AuditTrail.cs), [`Domain/PurchaseRequests.cs`](kode/src/Belajar.PipelineApi/Domain/PurchaseRequests.cs), [`Domain/WorkOrders.cs`](kode/src/Belajar.PipelineApi/Domain/WorkOrders.cs), dan [`Endpoints/PurchaseRequestEndpoints.cs`](kode/src/Belajar.PipelineApi/Endpoints/PurchaseRequestEndpoints.cs).

NFR-08 meminta catatan perubahan memuat pengguna, waktu UTC, nilai sebelum dan sesudah, serta correlation ID. Filter tidak tahu nilai sebelum perubahan, jadi audit ditulis di service domain, tempat informasinya tersedia.

```csharp
// File: src/Belajar.PipelineApi/Domain/WorkOrders.cs
        auditTrail.Append(new AuditEntry(
            "WorkOrder",
            number,
            "Release",
            actor.UserName,
            released.ReleasedAtUtc,
            Before: "status=Draft",
            After: "status=Released",
            correlation.CorrelationId));
```

Waktu diambil dari `TimeProvider`, bukan `DateTime.Now`. Penyimpanannya masih di memori dan contoh ini tidak memodelkan state work order, sehingga nilai `Before` ditulis tetap. Persistensi, nilai sebelum yang sebenarnya, dan jaminan bahwa audit tidak bisa diubah menyusul di modul data access dan capstone.

Endpoint purchase request dikelompokkan dengan `MapGroup`, dan hanya operasi tulisnya yang diberi filter:

```csharp
// File: src/Belajar.PipelineApi/Endpoints/PurchaseRequestEndpoints.cs
        var group = app.MapGroup("/api/v1/purchase-requests");
        // ...
        .AddEndpointFilter<RequireActorEndpointFilter>();
```

Hasil yang diharapkan: build sukses.

### Langkah 8 · Action filter pada controller

Salin [`Filters/RequireActorActionFilter.cs`](kode/src/Belajar.PipelineApi/Filters/RequireActorActionFilter.cs) dan [`Controllers/WorkOrdersController.cs`](kode/src/Belajar.PipelineApi/Controllers/WorkOrdersController.cs).

Work order dilayani controller MVC, supaya Anda melihat kedua gaya berdampingan. Aturannya sama, tetapi cara menghentikan eksekusi berbeda.

```csharp
// File: src/Belajar.PipelineApi/Filters/RequireActorActionFilter.cs
        if (!ActorHeader.TryRead(context.HttpContext.Request.Headers, out var userName))
        {
            // Mengisi Result tanpa memanggil next menghentikan eksekusi action.
            var problem = problemDetailsFactory.CreateProblemDetails(
                context.HttpContext,
                statusCode: StatusCodes.Status400BadRequest,
                title: ActorHeader.ErrorTitle);
            context.Result = new ObjectResult(problem) { StatusCode = problem.Status };
            return;
        }
```

`ProblemDetailsFactory` dipakai agar kustomisasi `correlationId` ikut berlaku. Attribute biasa tidak bisa menerima dependency lewat constructor, sehingga filter didaftarkan sebagai scoped di DI lalu dipasang dengan `ServiceFilter`:

```csharp
// File: src/Belajar.PipelineApi/Controllers/WorkOrdersController.cs
    [HttpPost("{number}/release")]
    [ServiceFilter<RequireActorActionFilter>]
    public ActionResult<ReleasedWorkOrder> Release(string number, ReleaseWorkOrderRequest request) =>
        service.Release(number, request.PlannedQuantity);
```

Aturan validasi header sendiri hanya ada di `ActorHeader`. Kedua filter adalah adaptor tipis. Kalau sebuah tim memakai satu gaya saja, tentu cukup satu filter.

Hasil yang diharapkan: build sukses.

### Langkah 9 · CORS

Salin [`Security/CorsSetup.cs`](kode/src/Belajar.PipelineApi/Security/CorsSetup.cs).

```csharp
// File: src/Belajar.PipelineApi/Security/CorsSetup.cs
        builder.Services.AddCors(options => options.AddPolicy(PolicyName, policy => policy
            .WithOrigins(origins) // daftar eksplisit, tanpa garis miring di akhir
            .WithMethods("GET", "POST")
            .WithHeaders("Content-Type", CorrelationId.HeaderName, ActorHeader.Name)
            // Tanpa ini JavaScript di browser tidak bisa membaca header correlation ID.
            .WithExposedHeaders(CorrelationId.HeaderName)));
```

Daftar origin datang dari konfigurasi `Cors:AllowedOrigins`, sehingga development, staging, dan production bisa berbeda. Kalau daftarnya kosong, tidak ada origin yang diizinkan. Origin dengan garis miring di akhir tidak akan cocok.

Hasil yang diharapkan: build sukses.

### Langkah 10 · Merangkai Program.cs

Ganti seluruh isi `Program.cs` bawaan template. Di sini semua service didaftarkan dan urutan pipeline ditentukan. Baris `public partial class Program;` membuat class itu bisa dirujuk project test.

```csharp
// File: src/Belajar.PipelineApi/Program.cs
using Belajar.PipelineApi.Domain;
using Belajar.PipelineApi.Endpoints;
using Belajar.PipelineApi.ErrorHandling;
using Belajar.PipelineApi.Filters;
using Belajar.PipelineApi.Observability;
using Belajar.PipelineApi.Security;

var builder = WebApplication.CreateBuilder(args);

builder.AddErpLogging();
builder.AddErpCors();

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<PurchaseRequestStore>();
builder.Services.AddSingleton<IAuditTrail, InMemoryAuditTrail>();
builder.Services.AddScoped<CorrelationContext>();
builder.Services.AddScoped<ActorContext>();
builder.Services.AddScoped<PurchaseRequestService>();
builder.Services.AddScoped<WorkOrderService>();
builder.Services.AddScoped<RequireActorActionFilter>();
builder.Services.AddControllers();

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        var correlation = context.HttpContext.RequestServices.GetRequiredService<CorrelationContext>();
        context.ProblemDetails.Extensions["correlationId"] = correlation.CorrelationId;
    };
});
builder.Services.AddExceptionHandler<FallbackExceptionHandler>();

var app = builder.Build();

// Urutan ini disengaja. Request melewati dari atas ke bawah, response sebaliknya.
app.UseMiddleware<CorrelationIdMiddleware>(); // 1. semua log berikutnya punya CorrelationId
app.UseErpRequestLogging();                   // 2. mengukur dan mencatat status akhir
app.UseExceptionHandler();                    // 3. mengubah exception menjadi ProblemDetails
app.UseStatusCodePages();                     // 4. memberi body pada 404/405 yang kosong
app.UseCors(CorsSetup.PolicyName);            // 5. menjawab preflight dan menambah header CORS

app.MapGet("/health", () => TypedResults.Ok(new { status = "ok" }));
app.MapPurchaseRequestApi();
app.MapControllers();

app.Run();

public partial class Program;
```

Header CORS tetap ada pada response 500, sehingga aplikasi web bisa membaca ProblemDetails dan menampilkan correlation ID ke pengguna. Test `Exception_Menjadi500TersanitasiDenganHeaderDanLogBerkorelasi` memeriksa itu sekaligus.

Klaim tentang urutan sebaiknya tidak dipercaya begitu saja, termasuk klaim di modul ini. `OrderingTests` menjalankan aplikasi kecil di atas `TestServer`, mencatat setiap langkah ke sebuah daftar, lalu membandingkannya persis:

```csharp
// File: tests/Belajar.PipelineApi.Tests/OrderingTests.cs
        Assert.Equal(
            [
                "A:masuk", "B:masuk",
                "group:sebelum", "endpoint1:sebelum", "endpoint2:sebelum",
                "handler",
                "endpoint2:sesudah", "endpoint1:sesudah", "group:sesudah",
                "B:keluar", "A:keluar"
            ],
            trace.Steps);
```

A dan B adalah middleware, sisanya endpoint filter. Seluruh filter berada di dalam seluruh middleware, apa pun urutan baris pendaftarannya, karena filter adalah bagian dari eksekusi endpoint di ujung pipeline. Saat ragu tentang urutan di aplikasi Anda sendiri, test semacam ini lebih cepat daripada membaca log secara manual.

Hasil yang diharapkan: `dotnet run --project .\src\Belajar.PipelineApi --urls http://localhost:5222` berjalan, dan `GET /health` menjawab 200 dengan header `X-Correlation-Id`.

### Langkah 11 · Menguji log, bukan hanya response

Salin semua file `.cs` dari folder [test](kode/tests/Belajar.PipelineApi.Tests) ke project test.

Log adalah bagian dari kontrak operasional, jadi layak diuji. Karena setup memakai `ReadFrom.Services`, test cukup mendaftarkan sink in-memory ke DI.

```csharp
// File: tests/Belajar.PipelineApi.Tests/ApiFactory.cs
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<ILogEventSink>(Sink);
            OverrideServices?.Invoke(services);
        });
```

Test lalu memeriksa property, bukan potongan teks:

```csharp
// File: tests/Belajar.PipelineApi.Tests/PipelineTests.cs
        var events = factory.Sink.ForCorrelationId("web-7f3a9c21");
        var business = Assert.Single(events, e => e.Properties.ContainsKey("PurchaseRequestNumber"));
        Assert.Equal("budi.santoso", business.Text("Actor"));
        Assert.Equal(12_500_000.50m, ((ScalarValue)business.Properties["TotalAmountIdr"]).Value);
        Assert.NotNull(business.TraceId);
```

Nilai uang tetap bertipe `decimal` di property log. Test negatif sama pentingnya: kirim token di query dan catatan rahasia di body, lalu pastikan keduanya tidak muncul di log mana pun.

Test konkurensi `RequestBersamaan_CorrelationIdTidakTertukar` menahan pembacaan body 25 request sampai semuanya melewati middleware, lalu mencocokkan ID di audit dan log. Tanpa penahan itu request bisa berjalan bergiliran dan kebocoran antar request tidak terlihat.

Hasil yang diharapkan: `dotnet test .\PipelineErp.slnx` melaporkan 39 test lulus.

### Menjalankan dan menguji

Dari folder project Anda, atau dari `kode/`:

```powershell
dotnet test .\PipelineErp.slnx
dotnet run --project .\src\Belajar.PipelineApi --urls http://localhost:5222
```

Di terminal lain:

```powershell
$headers = @{ 'X-Demo-User' = 'budi.santoso'; 'X-Correlation-Id' = 'demo-modul22-001' }
Invoke-WebRequest http://localhost:5222/api/v1/purchase-requests -Method Post -Headers $headers `
    -ContentType 'application/json' -Body '{"supplierCode":"SUP-001","totalAmountIdr":12500000}'
```

Hasil yang diharapkan: status 201, header `X-Correlation-Id: demo-modul22-001`, dan dua baris log JSON seperti ini (dipersingkat):

```text
{"@m":"Purchase request \"PR-00001\" dibuat senilai 12500000.","PurchaseRequestNumber":"PR-00001","TotalAmountIdr":12500000,"Actor":"budi.santoso","CorrelationId":"demo-modul22-001"}
{"@m":"HTTP \"POST\" \"/api/v1/purchase-requests/\" menjawab 201 dalam 41.3 ms","StatusCode":201,"CorrelationId":"demo-modul22-001"}
```

Di folder `kode/`, perintah `pwsh -NoProfile -File .\uji.ps1` menjalankan seluruh pemeriksaan modul, termasuk solusi latihan.

### Menelusuri satu keluhan

Sekarang skenario di awal modul bisa dijawab dengan langkah yang pasti:

1. Staf mengirim `correlationId` dari layar error.
2. Cari nilai itu di log. Anda mendapat log bisnis, log exception, dan log ringkasan milik request tersebut saja.
3. Log ringkasan memberi pola route, status, dan durasi; log exception memberi stack trace.
4. Bila request sempat mengubah data, entry audit dengan ID yang sama menunjukkan apa yang berubah.

Langkah keempat penting untuk kegagalan di tengah jalan. Pada contoh ini audit ditulis sebelum purchase request disimpan, tanpa transaksi. Di database sungguhan keduanya harus berada dalam satu transaksi, agar tidak ada audit tanpa data atau data tanpa audit.

## Konvensi & best practice production

**Jadikan urutan pipeline terlihat.** Kumpulkan pemanggilan `app.Use...()` berdekatan dan beri komentar alasan urutannya. Konfigurasi panjang dipindah ke extension method, tetapi urutan tetap dibaca di `Program.cs`.

**Template log selalu konstan.** Nilai masuk sebagai argumen. [Source generator](../../../05-lampiran/glosarium.md#source-generator) `[LoggerMessage]` menegakkan kebiasaan ini, memeriksa kecocokan parameter saat compile, dan menghindari alokasi ketika level tidak aktif.

**Nama property konsisten.** Pilih `CorrelationId`, `Actor`, `PurchaseRequestNumber`, lalu pakai nama yang sama di semua service. Pencarian lintas service bergantung pada keseragaman ini.

**Satu log ringkasan per request.** Hindari "masuk method" dan "keluar method" di mana-mana. Tambahkan konteks ke ringkasan lewat diagnostic context.

**Health check jangan membanjiri log.** Kita menurunkannya ke `Debug`, tetapi tetap `Error` bila gagal dengan status 500 ke atas.

**Teruskan correlation ID ke panggilan keluar.** Kalau API ERP memanggil layanan ekspedisi, header yang sama ikut dikirim. Latihan 4 mengerjakannya dengan delegating handler.

> [!IMPORTANT]
> **Di production:** tulis log ke stdout sebagai JSON dan serahkan pengiriman, retensi, serta kontrol akses ke platform logging. Tentukan siapa boleh membaca log dan berapa lama disimpan sebelum aplikasi menerima data asli. Log yang memuat data pribadi tunduk pada kewajiban yang sama dengan database.

**CORS sesempit kebutuhan.** Sebutkan origin, method, dan header satu per satu. `AllowAnyOrigin` bersama `AllowCredentials` ditolak saat policy dibangun, dan mengakalinya dengan `SetIsOriginAllowed(_ => true)` sama berbahayanya. Kalau browser mengakses API lewat reverse proxy di origin yang sama dengan aplikasi web, CORS tidak diperlukan sama sekali.

**Jangan membuat filter hanya untuk mencatat eksekusi action.** MVC sudah mencatatnya pada level `Information` di kategori `Microsoft.AspNetCore`. Konfigurasi kita sengaja mematikannya karena log ringkasan request sudah cukup; saat diagnosis, nyalakan lewat override level. Filter yang menulis log sebaiknya berfokus pada konteks bisnis.

## Kesalahan umum (anti-pattern)

### 1. Interpolasi string di pesan log

```csharp
// File: src/Belajar.PipelineApi/Domain/PurchaseRequests.cs (salah)
logger.LogInformation($"Purchase request {number} dibuat senilai {total}");
```

Akibatnya: setiap pesan menjadi template berbeda, tidak ada property yang bisa difilter, dan string dibentuk walaupun levelnya mati.

```csharp
// File: src/Belajar.PipelineApi/Domain/PurchaseRequests.cs
    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Purchase request {PurchaseRequestNumber} dibuat senilai {TotalAmountIdr}.")]
    private static partial void LogCreated(
        ILogger logger, string purchaseRequestNumber, decimal totalAmountIdr);
```

### 2. Mempercayai correlation ID dari client

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs (salah)
var correlationId = httpContext.Request.Headers["X-Correlation-Id"].ToString();
logger.LogInformation("Request {CorrelationId}", correlationId);
```

Akibatnya: nilai kosong lolos sebagai ID, nilai raksasa digandakan ke setiap baris, dan teks pilihan penyerang masuk ke log serta tabel audit.

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs
        var incoming = httpContext.Request.Headers[CorrelationId.HeaderName];
        var accepted = incoming.Count == 1 && CorrelationId.IsValid(incoming[0]);
        var correlationId = accepted ? incoming[0]! : CorrelationId.NewId();
```

### 3. Memasang header response secara langsung

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs (salah)
httpContext.Response.Headers["X-Correlation-Id"] = correlationId;
await next(httpContext);
```

Akibatnya: pada jalur sukses tampak benar, tetapi saat terjadi exception, exception handler membersihkan response dan header hilang tepat ketika paling dibutuhkan. Test `HeaderYangDipasangLangsung_HilangSaatExceptionHandlerBekerja` mereproduksinya.

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs
        httpContext.Response.OnStarting(() =>
        {
            httpContext.Response.Headers[CorrelationId.HeaderName] = correlationId;
            return Task.CompletedTask;
        });
```

> [!WARNING]
> **Jebakan:** test yang hanya menguji jalur sukses tidak akan menemukan kesalahan ini. Setiap middleware yang menambah header atau konteks perlu diuji juga pada jalur exception dan jalur 404.

### 4. Menyalakan semua field HttpLogging

```csharp
// File: solusi/latihan-3/Latihan3.Api/Program.cs (salah)
builder.Services.AddHttpLogging(o => o.LoggingFields = HttpLoggingFields.All);
```

Akibatnya: body request login atau data kontak PIC tertulis apa adanya, ditambah biaya buffering body. Biasanya dinyalakan "sebentar untuk debug" lalu terlupa.

```csharp
// File: solusi/latihan-3/Latihan3.Api/Program.cs
    // Deny-by-default: tanpa header, query, dan body.
    options.LoggingFields = HttpLoggingFields.RequestMethod
        | HttpLoggingFields.RequestPath
        | HttpLoggingFields.ResponseStatusCode
        | HttpLoggingFields.Duration;
    options.CombineLogs = true;
```

### 5. Service scoped di constructor middleware

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs (salah)
public sealed class CorrelationIdMiddleware(RequestDelegate next, CorrelationContext correlation)
```

Akibatnya: dengan validasi scope aktif (default di Development) aplikasi gagal saat startup. Tanpa validasi, middleware memegang satu instance dari root container yang ditimpa oleh setiap request, sedangkan service di scope request menerima instance lain yang masih kosong. Audit dan ProblemDetails kehilangan correlation ID tanpa error apa pun; test `TanpaValidasiScope_ServiceDiRequestAdalahInstanceLainYangKosong` memperlihatkannya. Data antar pengguna baru tercampur bila middleware itu membaca lagi nilai bersama tersebut setelah `await`.

```csharp
// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs
public sealed partial class CorrelationIdMiddleware(
    RequestDelegate next,
    ILogger<CorrelationIdMiddleware> logger)
{
    // Service scoped diterima lewat parameter InvokeAsync, bukan lewat constructor.
    public async Task InvokeAsync(HttpContext httpContext, CorrelationContext correlation)
    {
        // ...
    }
}
```

### 6. Menganggap CORS sebagai pengaman API

```csharp
// File: src/Belajar.PipelineApi/Security/CorsSetup.cs (salah)
// "Sudah aman, hanya aplikasi web kita yang boleh memanggil."
policy.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
```

Akibatnya: ada dua kekeliruan sekaligus. Komentarnya salah karena client selain browser tidak terikat CORS. Konfigurasinya mengizinkan situs mana pun membaca response dengan kredensial pengguna yang sedang login.

```csharp
// File: src/Belajar.PipelineApi/Security/CorsSetup.cs
        builder.Services.AddCors(options => options.AddPolicy(PolicyName, policy => policy
            .WithOrigins(origins) // daftar eksplisit, tanpa garis miring di akhir
            .WithMethods("GET", "POST")
            .WithHeaders("Content-Type", CorrelationId.HeaderName, ActorHeader.Name)
            // Tanpa ini JavaScript di browser tidak bisa membaca header correlation ID.
            .WithExposedHeaders(CorrelationId.HeaderName)));
```

Perlindungan terhadap pemanggil yang tidak berhak datang dari authentication dan authorization di server, yang dibahas di modul security.

## Di dunia nyata

Dalam ERP internal, keluhan jarang datang sebagai laporan teknis. Pola yang umum: layar error menampilkan kode rujukan, pengguna mengirim tangkapan layarnya ke tim IT, dan engineer mencari kode itu di platform log. Karena itu `WithExposedHeaders` dan `correlationId` di ProblemDetails bukan hiasan.

Satu proses bisnis juga sering melewati beberapa sistem, misalnya aplikasi web, API ERP, layanan gudang lama, dan layanan ekspedisi. Kesepakatan nama header antar tim menentukan apakah jejaknya bisa disambung. Sebagian organisasi memakai trace ID W3C untuk keperluan ini dan tidak menambah header lain; itu pilihan yang sah bila seluruh sistem mendukungnya. Sistem lama yang tidak mendukung `traceparent` biasanya masih bisa meneruskan satu header teks.

Hati-hati dengan reverse proxy dan API gateway. Banyak produk bisa membuat atau menimpa header korelasi. Putuskan siapa pembuat ID yang berwenang dan tetap validasi di aplikasi, karena tidak semua jalur masuk melewati gateway, misalnya panggilan dari jaringan internal.

Audit dan log aplikasi juga berbeda tujuan. Log boleh dirotasi dan dibuang; audit transaksi keuangan punya aturan retensi dan tidak boleh bergantung pada platform log. Correlation ID adalah jembatan di antara keduanya.

## Latihan

1. **[Dasar] Mode pemeliharaan.** Buat middleware yang menjawab 503 dengan header `Retry-After` dan body ProblemDetails saat `Maintenance:Enabled` bernilai `true`, kecuali untuk `/health`. Semua response, termasuk 503, membawa `X-Content-Type-Options: nosniff`. Solusi: [latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* test membuktikan 503 pada endpoint bisnis, 200 pada `/health`, dan header `nosniff` pada keduanya.
2. **[Menengah] Filter kode gudang.** Wajibkan header `X-Warehouse-Code` bernilai `JPR` atau `SBY` pada satu endpoint Minimal API dan satu action controller, dengan aturan yang ditulis sekali. Solusi: [latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* kode asing menghasilkan 400 `application/problem+json` dan ledger tetap kosong pada kedua gaya.
3. **[Menengah] HTTP logging deny-by-default.** Konfigurasikan `HttpLogging` agar hanya mencatat method, path, status, dan durasi; aktifkan body hanya untuk endpoint stock count dengan batas ukuran; matikan untuk `/health`. Solusi: [latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* test membuktikan data PIC dan query string tidak ada di log, body stock count ada, dan `/health` tidak dicatat.
4. **[Tantangan] Meneruskan correlation ID.** Buat `DelegatingHandler` yang menambahkan `X-Correlation-Id` pada panggilan `HttpClient` ke layanan ekspedisi fiktif. Jelaskan mengapa service scoped tidak bisa dipakai langsung di handler; bekalnya ada di [Meneruskan ke panggilan keluar](#meneruskan-ke-panggilan-keluar). Solusi: [latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* 20 request paralel masing-masing meneruskan ID miliknya, dan panggilan di luar request tidak membawa header karangan.

Setelah selesai, coba ubah satu hal pada solusi Anda lalu jalankan test lagi, misalnya menukar urutan dua middleware atau menghapus `WithHttpLogging`. Test yang tetap lulus setelah perilakunya Anda rusak menandakan bagian itu belum benar-benar diperiksa.

## Ringkasan

- Urutan pendaftaran middleware adalah urutan eksekusi; response berjalan terbalik. `WebApplication` menambahkan routing di awal tanpa Anda minta.
- Middleware untuk semua request; endpoint filter dan action filter untuk handler tertentu setelah model binding.
- Middleware berbasis konvensi hidup selama aplikasi, jadi service scoped diterima lewat `InvokeAsync`.
- Pasang header lewat `OnStarting` agar bertahan setelah exception handler.
- Di .NET 10, exception yang ditangani `IExceptionHandler` harus Anda catat sendiri.
- Correlation ID dari client wajib divalidasi, dan tidak boleh dipakai untuk keputusan keamanan.
- Catat metadata yang dipilih, bukan body dan query. Output JSON mencegah baris log palsu.
- CORS mengatur apa yang boleh dibaca browser, bukan siapa yang boleh mengakses API.

## Referensi resmi

- [ASP.NET Core middleware dan urutannya](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/)
- [Menulis custom middleware](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/write)
- [Filter pada Minimal API](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/min-api-filters)
- [Filter pada controller MVC](https://learn.microsoft.com/en-us/aspnet/core/mvc/controllers/filters)
- [Logging di .NET dan ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/logging/)
- [Logging dengan source generator](https://learn.microsoft.com/en-us/dotnet/core/extensions/logger-message-generator)
- [RouteHandlerOptions.ThrowOnBadRequest](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.routing.routehandleroptions.throwonbadrequest)
- [Mengakses HttpContext dan IHttpContextAccessor](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/http-context)
- [HTTP logging](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/http-logging/) dan [daftar HttpLoggingFields](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.httplogging.httploggingfields)
- [Breaking change .NET 10: diagnostik exception handler](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/10/exception-handler-diagnostics-suppressed)
- [Mengaktifkan CORS di ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/cors)
- [MDN: Cross-Origin Resource Sharing](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)
- [IHttpClientFactory dan scope message handler](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory)
- [Serilog.AspNetCore](https://github.com/serilog/serilog-aspnetcore) dan [package 10.0.0 di NuGet](https://www.nuget.org/packages/Serilog.AspNetCore/10.0.0)
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [W3C Trace Context](https://www.w3.org/TR/trace-context/)

## Checkpoint capstone

Terapkan modul ini ke [capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md). Targetnya melengkapi [M1-F09](../../capstone-erp-manufaktur/README.md#9-fitur-per-milestone) (error konsisten, OpenAPI, structured logging dengan correlation ID; dua yang pertama dari modul 21) dan menyiapkan field correlation ID untuk [NFR-08](../../capstone-erp-manufaktur/README.md#10-kebutuhan-non-fungsional).

- [ ] Setiap response, termasuk 400, 404, dan 500, membawa `X-Correlation-Id`, dan ProblemDetails, bila ditulis, memuat nilai yang sama.
- [ ] Nilai header dari client yang tidak valid diganti dan tidak muncul di log.
- [ ] Semua log dalam satu request memuat `CorrelationId` dan trace ID, ditulis sebagai JSON.
- [ ] Exception tak tertangani tercatat tepat satu kali dengan detail, tanpa detail itu bocor ke response.
- [ ] Body, query string, dan data kontak PIC tidak masuk log.
- [ ] Bentuk catatan audit memuat pengguna, waktu UTC, nilai sebelum dan sesudah, serta correlation ID. Immutability dan retensi NFR-08 belum diselesaikan di modul ini.
- [ ] Policy CORS menyebut origin aplikasi web secara eksplisit.

---

← [21 · Validation, error handling & dokumentasi API](../21-validation-error-handling-dan-dokumentasi-api/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [23 · Data access 1: ORM & migrations](../23-data-access-orm-dan-migrations/README.md) →
