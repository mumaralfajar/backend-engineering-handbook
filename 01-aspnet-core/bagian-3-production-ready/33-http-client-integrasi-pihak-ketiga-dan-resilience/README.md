# Modul 33 · HTTP client, integrasi pihak ketiga & resilience

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 20 · REST API: routing, DTO, pagination & versioning](../../bagian-2-fondasi-framework/20-rest-api-routing-dto-pagination-dan-versioning/README.md), [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)

Di sistem internal seperti mini ERP **PT Jati Rekaan Furnitama** (`JRF`), database dan service internal berada di bawah kendali tim Anda sendiri. Begitu sistem harus berbicara dengan pihak ketiga—misalnya API perusahaan ekspedisi untuk mengirim Delivery Order (DO), gateway pembayaran, atau platform e-faktur—Anda tidak lagi mengendalikan latensi, ketersediaan, maupun keandalan jaringan di seberang sana. Server ekspedisi bisa melambat selama 30 detik karena lonjakan kiriman akhir bulan, mengembalikan `503 Service Unavailable` sesaat setelah restart, atau mengirim ulang notifikasi status pengiriman yang sama dua kali karena koneksi putus sebelum menerima balasan `200 OK` dari server Anda.

Modul ini membahas dua sisi integrasi eksternal yang siap production di ASP.NET Core (.NET 10): **panggilan keluar (outbound)** yang tangguh dan **penerimaan [webhook](../../../05-lampiran/glosarium.md#webhook) masuk (inbound)** yang aman serta idempotent. Di sisi konsep dan production, kita membedah pengelolaan koneksi lewat `IHttpClientFactory`, Typed Client, pipeline [resilience](../../../05-lampiran/glosarium.md#resilience) resmi `Microsoft.Extensions.Http.Resilience` (berbasis Polly v8), serta strategi `Idempotency-Key`. Di sisi praktik (`kode/ErpResilience.slnx`), kita membedah `CourierIntegrationService` sebagai **simulator in-memory offline** agar seluruh skenario [retry](../../../05-lampiran/glosarium.md#retry), [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), verifikasi signature `HMACSHA256`, dan deduplikasi `EventId` (`M2-F08`) dapat diuji secara deterministik tanpa bergantung pada server ekspedisi sungguhan di internet.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Mengonfigurasi `IHttpClientFactory` dan Typed Client beserta pengaturan [timeout](../../../05-lampiran/glosarium.md#timeout) dan rotasi handler untuk mencegah kehabisan socket (`TIME_WAIT` port exhaustion) maupun DNS stale.
2. Merancang pipeline [resilience](../../../05-lampiran/glosarium.md#resilience) menggunakan `Microsoft.Extensions.Http.Resilience` (Polly v8) yang memadukan attempt timeout, [retry](../../../05-lampiran/glosarium.md#retry) dengan exponential backoff dan jitter, [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), serta total request timeout.
3. Menerapkan [idempotency](../../../05-lampiran/glosarium.md#idempotency) pada panggilan HTTP keluar menggunakan header `Idempotency-Key` sehingga percobaan ulang operasi `POST` tidak menciptakan duplikasi pengiriman atau tagihan.
4. Memverifikasi keaslian payload [webhook](../../../05-lampiran/glosarium.md#webhook) masuk menggunakan `HMACSHA256` pada raw body dan perbandingan constant-time (`CryptographicOperations.FixedTimeEquals`) untuk menolak payload palsu dengan status `401 Unauthorized`.
5. Mengimplementasikan deduplikasi webhook berbasis `EventId` (`ProcessedWebhooks`) sehingga pengiriman ulang event oleh penyedia eksternal hanya memutasi status Delivery Order (DO) satu kali.
6. Menguji alur integrasi outbound dan inbound secara terpadu menggunakan `WebApplicationFactory<Program>` dengan respons error standar [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`503` dan `401`).

## Konsep

### Masalah yang diselesaikan

Bayangkan operasional harian di gudang **PT Jati Rekaan Furnitama** di Jepara dan gudang distribusi Surabaya. Setiap kali bagian gudang menerbitkan Delivery Order (`DO`) untuk mengirim pesanan meja makan ke toko mebel pelanggan, sistem ERP harus memanggil API mitra ekspedisi agar nomor resi diterbitkan dan kurir menjemput barang. Sebaliknya, ketika barang sudah diterima toko, server ekspedisi mengirim webhook ke endpoint ERP kita untuk mengubah status DO menjadi `DELIVERED`.

Tanpa arsitektur integrasi yang dirancang matang, empat kegagalan klasik hampir pasti muncul di production:

1. **Port exhaustion dan thread starvation:** Developer membuat `new HttpClient()` di setiap request `POST /api/v1/courier/dispatch`. Saat trafik naik, socket TCP yang sudah ditutup tertahan di status `TIME_WAIT` sistem operasi selama puluhan detik hingga port keluar habis (`SocketException`). Di sisi lain, jika API ekspedisi macet tanpa timeout eksplisit, worker thread ASP.NET Core ikut tersandera menunggu respons sampai seluruh aplikasi tidak bisa melayani endpoint lain yang bahkan tidak berhubungan dengan ekspedisi.
2. **Retry storm yang memperparah gangguan:** Saat server ekspedisi mulai kewalahan dan lambat, aplikasi ERP melakukan retry instan bertubi-tubi tanpa jeda dan tanpa batas. Alih-alih pulih, server ekspedisi justru dibanjiri permintaan ulang yang semakin mematikannya, dan seluruh pengguna ERP merasakan antrean melambat drastis.
3. **Duplikasi transaksi akibat retry `POST`:** Request `POST` pengiriman DO sebenarnya sudah diterima dan diproses oleh ekspedisi, tetapi respons `200 OK` terlambat sampai karena jaringan tersendat sehingga client ERP mengalami timeout. Jika ERP mengulang `POST` tanpa kunci idempotency, ekspedisi mencatat dua kali penjemputan untuk satu DO yang sama.
4. **Webhook palsu dan pemrosesan ganda:** Endpoint webhook harus terbuka agar bisa dipanggil oleh server ekspedisi dari luar jaringan internal. Tanpa verifikasi signature kriptografis, siapa pun yang menebak URL endpoint dapat mengirim JSON palsu berstatus `DELIVERED`. Selain itu, penyedia webhook hampir selalu menjamin pengiriman *at-least-once*: jika server Anda lambat membalas `200 OK`, ekspedisi akan mengirim ulang `EventId` yang sama berkali-kali.

```mermaid
flowchart LR
    ERP["Sales / Logistics Service"] --> CB{"Circuit Breaker CLOSED?"}
    CB -->|"OPEN (gagal beruntun)"| E503["503 Service Unavailable (ProblemDetails)"]
    CB -->|"CLOSED"| RET["Retry 3x Backoff + Timeout 5s"]
    RET -->|"200 OK"| DO["Update Resi Pengiriman DO"]
    WH["Webhook Ekspedisi"] --> SIG{"HMAC-SHA256 Valid & EventId Baru?"}
    SIG -->|"Signature Salah"| E401["401 Unauthorized"]
    SIG -->|"Valid & Baru"| UPD["Update Status DO 1x"]
```

Diagram di atas merangkum dua jalur utama pada modul ini. Jalur atas melindungi panggilan keluar dari ERP menuju ekspedisi agar cepat gagal ketika mitra sedang down, sementara jalur bawah menjaga pintu masuk webhook agar hanya event asli dan belum pernah diproses yang boleh mengubah status dokumen ERP.

---

### `IHttpClientFactory`, socket exhaustion, dan Typed Client

Pada .NET, `HttpClient` mengimplementasikan `IDisposable`. Secara naluriah, banyak developer membungkusnya dengan blok `using var client = new HttpClient();` di dalam method service atau controller. Pola ini justru menjadi sumber bug klasik di production karena setiap instance `HttpClient` secara default membuat `HttpMessageHandler` (yang membungkus `SocketsHttpHandler`) dan membuka pool koneksi TCP sendiri.

Ketika `HttpClient` di-dispose, koneksi TCP di bawahnya tidak langsung lenyap dari sistem operasi. Koneksi masuk ke fase `TIME_WAIT` (biasanya 30–120 detik tergantung konfigurasi OS) untuk memastikan paket yang tersesat di jaringan tidak salah masuk ke koneksi baru. Pada beban ratusan request per detik, ratusan socket baru dibuka dan ditutup terus-menerus sampai rentang ephemeral port sistem operasi habis. Akibatnya aplikasi melempar `SocketException: Only one usage of each socket address is normally permitted` atau `Address already in use`.

Pendekatan ekstrem sebaliknya—menyimpan satu `private static readonly HttpClient` seumur hidup aplikasi—memang menyelesaikan masalah port exhaustion, tetapi memunculkan masalah baru: **DNS stale**. Jika alamat IP di balik domain `api.ekspedisi.test` berubah (misalnya karena failover load balancer atau blue-green deployment di sisi mitra), `HttpClient` statis yang mempertahankan koneksi keep-alive selamanya tidak akan pernah melakukan DNS lookup ulang sehingga request terus mengarah ke IP lama yang sudah mati.

`IHttpClientFactory` di ASP.NET Core menyelesaikan kedua masalah tersebut sekaligus melalui pemisahan tanggung jawab:

- **`HttpClient` menjadi objek ringan berumur pendek:** Anda boleh (dan memang seharusnya) mengambil instance `HttpClient` baru per scope atau per request melalui DI. Memanggil `Dispose()` pada `HttpClient` tidak langsung menutup socket TCP di bawahnya.
- **`HttpMessageHandler` dikelola dalam pool oleh factory:** Factory menyimpan `HttpMessageHandler` aktif selama `HandlerLifetime` (default **2 menit**). Selama masa hidup itu, semua `HttpClient` yang dibuat untuk nama client yang sama berbagi pool koneksi TCP yang sama. Setelah 2 menit berlalu, factory membuat handler baru untuk request berikutnya (yang memicu DNS lookup segar), sementara handler lama dipindahkan ke antrean kadaluwarsa dan baru di-dispose setelah seluruh request yang masih memakainya selesai.

Untuk kode aplikasi yang bersih dan mudah diuji, pola yang paling dianjurkan adalah **Typed Client**. Alih-alih menyuntikkan `IHttpClientFactory` lalu memanggil `factory.CreateClient("courier")` dengan string rawan salah ketik di banyak tempat, Anda membungkus semua detail HTTP (base URL, header otentikasi, serialisasi JSON, mapping DTO) di dalam satu class khusus, misalnya `CourierHttpClient`.

```csharp
// Pseudo-code, tidak untuk dijalankan (ilustrasi registrasi Typed Client di Program.cs production)
builder.Services.AddHttpClient<CourierHttpClient>(client =>
{
    client.BaseAddress = new Uri(builder.Configuration["Courier:BaseUrl"]!);
    client.DefaultRequestHeaders.Add("Accept", "application/json");
    // Matikan Timeout bawaan HttpClient (100 detik) jika sudah dikelola oleh resilience pipeline,
    // atau set batas atas mutlak sebagai pengaman terakhir.
    client.Timeout = Timeout.InfiniteTimeSpan;
});
```

Perlu diperhatikan bahwa Typed Client secara default didaftarkan dengan lifetime **Transient** di DI container. Artinya, Anda tidak boleh menyuntikkan Typed Client ke dalam service ber-lifetime **Singleton** karena Typed Client tersebut akan tertahan selamanya (captive dependency) dan tidak lagi mendapat rotasi handler dari `IHttpClientFactory`. Jika Anda membutuhkan akses dari `BackgroundService` atau Singleton, gunakan `IHttpClientFactory` langsung atau buat `IServiceScope` per eksekusi.

---

### Pipeline resilience dengan `Microsoft.Extensions.Http.Resilience` (Polly v8)

Pada .NET modern (.NET 8 ke atas hingga .NET 10), Microsoft bekerja sama dengan tim Polly v8 merilis paket resmi `Microsoft.Extensions.Http.Resilience`. Paket ini menggantikan pola lama `Microsoft.Extensions.Http.Polly` (Polly v7) yang memerlukan banyak boilerplate dan alokasi objek per eksekusi. Dengan Polly v8, pipeline resilience dibangun dengan alokasi memori minimal dan terintegrasi langsung dengan `ILogger` serta metrik OpenTelemetry.

Satu panggilan `AddStandardResilienceHandler()` menyusun lima lapis strategi secara berurutan dari lapisan terluar ke terdalam:

| Urutan (Luar ke Dalam) | Strategi | Peran utama | Nilai default standar |
|---|---|---|---|
| 1 (Terluar) | **Rate Limiter** | Membatasi jumlah request bersamaan keluar agar service Anda tidak membanjiri mitra | Concurrency limit (mis. 1000 permit) |
| 2 | **Total Request Timeout** | Batas waktu mutlak untuk keseluruhan operasi **termasuk semua retry dan jeda backoff** | 30 detik |
| 3 | **Retry** | Mengulang panggilan pada transient error dengan exponential backoff + jitter | 3 kali retry, jeda awal 2 detik, exponential + jitter |
| 4 | **Circuit Breaker** | Memutus aliran request sementara saat rasio kegagalan melewati ambang batas | Failure ratio 10%, min throughput 100, sampling 30 detik, break 5 detik |
| 5 (Terdalam) | **Attempt Timeout** | Batas waktu untuk **satu kali** percobaan HTTP ke jaringan | 10 detik |

Mengapa urutan luar-ke-dalam ini krusial? Perhatikan posisi **Circuit Breaker** yang berada di *dalam* **Retry**, dan **Attempt Timeout** yang berada di *dalam* **Circuit Breaker**:

- Jika satu percobaan HTTP melewati `AttemptTimeout` (misalnya 5 detik), attempt tersebut dibatalkan lewat `CancellationToken`. Pembatalan ini dicatat sebagai satu kegagalan oleh Circuit Breaker, lalu Retry menangkap kegagalan tersebut dan menjadwalkan percobaan ulang.
- Jika kegagalan beruntun membuat **Circuit Breaker** berpindah ke status `OPEN`, percobaan retry berikutnya (dan request baru dari pengguna lain) langsung ditolak oleh Circuit Breaker dalam hitungan mikrodetik tanpa menyentuh jaringan sama sekali, hingga durasi `BreakDuration` berakhir.
- **Total Request Timeout** membungkus semuanya di luar. Meskipun Retry dijadwalkan 3 kali dengan backoff, pengguna yang memanggil endpoint ERP tidak akan pernah menunggu lebih dari batas total (misalnya 15 detik).

#### Mengapa backoff harus memakai jitter?

Ketika layanan ekspedisi mengalami gangguan singkat selama 2 detik lalu pulih, bayangkan 500 request ERP yang gagal bersamaan pada detik ke-0. Jika semua request memakai jeda tetap (misalnya tepat 2 detik), maka pada detik ke-2 seluruh 500 request akan menembak ulang server ekspedisi pada milidetik yang sama—fenomena ini disebut **thundering herd**. Dengan **exponential backoff + decorrelated jitter** (jeda acak kecil yang ditambahkan ke jeda eksponensial, misalnya 1 detik + acak, 2 detik + acak, 4 detik + acak), beban percobaan ulang tersebar merata sehingga server mitra memiliki ruang bernapas untuk pulih.

#### Siklus state Circuit Breaker (`CLOSED` → `OPEN` → `HALF-OPEN`)

**Circuit breaker** bekerja persis seperti sekering listrik di rumah. Tujuannya bukan sekadar menghemat waktu tunggu pengguna, melainkan mencegah kegagalan satu dependensi merambat (cascading failure) hingga melumpuhkan seluruh aplikasi ERP.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN : Rasio gagal >= ambang batas pada jendela sampling
    OPEN --> HALF_OPEN : Durasi break berakhir
    HALF_OPEN --> CLOSED : Percobaan uji coba berhasil
    HALF_OPEN --> OPEN : Percobaan uji coba gagal lagi
```

1. **`CLOSED` (Normal):** Semua request diteruskan ke server ekspedisi. Circuit breaker memantau hasil sukses/gagal dalam jendela waktu berjalan (sliding window) setelah jumlah minimum request (`MinimumThroughput`) tercapai.
2. **`OPEN` (Terputus):** Begitu rasio kegagalan mencapai ambang batas (misalnya `>= 50%` pada jendela panggilan terakhir), sirkuit terbuka. Semua panggilan berikutnya langsung gagal cepat (*fail fast*) dengan `BrokenCircuitException` (yang di endpoint kita dipetakan menjadi HTTP `503 Service Unavailable` berformat Problem Details) tanpa mengirim paket jaringan.
3. **`HALF-OPEN` (Uji coba pemulihan):** Setelah masa istirahat (`BreakDuration`, misalnya 15–30 detik) berlalu, sirkuit mengizinkan satu request uji coba lewat. Jika sukses, sirkuit kembali `CLOSED`. Jika gagal, sirkuit kembali `OPEN` untuk satu siklus istirahat lagi.

Berikut contoh bagaimana `AddStandardResilienceHandler` dikonfigurasi di `Program.cs` pada aplikasi production yang memakai `IHttpClientFactory` nyata:

```csharp
// Pseudo-code, tidak untuk dijalankan (ilustrasi konfigurasi Polly v8 di production)
builder.Services.AddHttpClient<CourierHttpClient>(client =>
{
    client.BaseAddress = new Uri("https://api.ekspedisi.test");
})
.AddStandardResilienceHandler(options =>
{
    // Batas waktu satu kali percobaan HTTP
    options.AttemptTimeout.Timeout = TimeSpan.FromSeconds(5);

    // Maksimal 3 kali retry dengan exponential backoff + jitter
    options.Retry.MaxRetryAttempts = 3;
    options.Retry.Delay = TimeSpan.FromMilliseconds(500);
    options.Retry.BackoffType = DelayBackoffType.Exponential;
    options.Retry.UseJitter = true;

    // Circuit breaker terbuka jika >= 50% gagal pada minimal 10 request dalam 30 detik
    options.CircuitBreaker.FailureRatio = 0.5;
    options.CircuitBreaker.MinimumThroughput = 10;
    options.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
    options.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(15);

    // Batas total waktu seluruh rangkaian retry
    options.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(15);
});
```

Bandingkan konfigurasi production di atas dengan simulator offline yang ada di `kode/src/Belajar.ResilienceApi/CourierIntegrationService.cs`. Di proyek latihan `kode/`, kita sengaja menyimulasikan logika inti retry maksimal 3 kali dan sliding-window circuit breaker berkapasitas 4 panggilan tanpa melakukan panggilan jaringan keluar atau menunggu timer `Delay` sungguhan, sehingga unit/integration test berjalan dalam hitungan milidetik dan 100% deterministik.

---

### Idempotency panggilan keluar dan bahaya retry pada `POST`

Tidak semua kegagalan HTTP boleh di-retry, dan tidak semua metode HTTP aman untuk diulang. Secara spesifikasi HTTP, `GET`, `PUT`, dan `DELETE` bersifat idempotent (mengulanginya berkali-kali menghasilkan state akhir yang sama di server tujuan), sedangkan `POST` secara default **tidak idempotent**.

Pertimbangkan skenario berikut saat bagian gudang **PT Jati Rekaan Furnitama** memanggil `POST /dispatches` ke API ekspedisi:

1. ERP mengirim request `POST` untuk `DO/JRF/2026/06/00001`.
2. Server ekspedisi menerima request, mencatat jadwal jemput kurir di databasenya, lalu mulai mengirim respons `201 Created`.
3. Sebelum byte respons sampai ke server ERP, terjadi putus koneksi singkat atau batas `AttemptTimeout` (5 detik) habis.
4. Dari sudut pandang ERP, panggilan dianggap gagal (`TaskCanceledException` / timeout).

Jika pipeline resilience Anda langsung melakukan retry `POST` tanpa pengaman apa pun, server ekspedisi akan menerima `POST` kedua dan menganggapnya sebagai order pengiriman baru. Akibatnya dua truk kurir datang menjemput pesanan yang sama, atau perusahaan ditagih biaya kirim dua kali.

Untuk membuat retry pada `POST` aman:

- **Sertakan header `Idempotency-Key` yang deterministik:** Gunakan identitas bisnis yang unik per aksi pengiriman, misalnya `$"dispatch-{doNo}"` atau `Guid` yang sudah disimpan di tabel outbox/dokumen ERP **sebelum** request HTTP pertama dikirim. Jangan pernah menghasilkan `Guid.NewGuid()` baru di dalam delegasi retry, karena setiap percobaan ulang akan membawa kunci berbeda sehingga tujuan idempotency gagal total.
- **Filter status code yang di-retry:** Hanya lakukan retry pada **transient failure**—yakni `HttpRequestException` (koneksi gagal/putus), timeout (`TaskCanceledException` yang bukan karena `CancellationToken` caller dibatalkan), `408 Request Timeout`, `429 Too Many Requests` (hormati header `Retry-After` bila ada), dan `5xx` (`500`, `502`, `503`, `504`). Jangan pernah mengulang `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, atau `422 Unprocessable Entity`, karena mengulanginya 3 kali hanya membuang waktu dan kuota untuk error validasi/otorisasi yang hasilnya pasti tetap gagal.
- **Alternatif non-idempotent:** Jika mitra ekspedisi tidak mendukung `Idempotency-Key`, matikan retry otomatis pada endpoint `POST` yang bermutasi, atau lakukan rekonsiliasi status (`GET /dispatches?reference=DO-001`) sebelum memutuskan mengirim `POST` baru.

---

### Keamanan webhook masuk: verifikasi HMAC-SHA256 dan timing attack

Pada komunikasi outbound, ERP Anda adalah client yang memanggil server ekspedisi. Pada komunikasi **webhook**, posisinya berbalik: server ekspedisi mengirim `POST` ke endpoint publik ERP Anda setiap kali status paket berubah (`PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, atau `RETURNED`).

Karena endpoint webhook harus bisa diakses dari internet (tidak dilindungi sesi login user ERP), Anda wajib memverifikasi dua hal sebelum mempercayai isi payload: **keaslian pengirim (authenticity)** dan **keutuhan isi (integrity)**. Mekanisme standar industri yang paling banyak dipakai oleh penyedia ekspedisi maupun payment gateway adalah tanda tangan digital berbasis **HMAC-SHA256** (*Hash-based Message Authentication Code*).

Cara kerjanya:

1. ERP dan mitra ekspedisi berbagi satu rahasia bersama (*shared secret*), misalnya disimpan di Secret Manager / Azure Key Vault.
2. Sebelum mengirim webhook, server ekspedisi menghitung hash `HMACSHA256(secret, rawBodyBytes)` dan melampirkannya dalam format hex di header HTTP, misalnya `X-Signature`.
3. Saat ERP menerima request, endpoint membaca **raw body persis seperti yang dikirim di kabel jaringan** (sebelum di-deserialize menjadi object C#), menghitung ulang `HMACSHA256` dengan secret yang sama, lalu membandingkan hasilnya dengan nilai header `X-Signature`.

Mengapa harus membaca `rawBody` alih-alih men-serialize ulang object `WebhookPayload`? Karena deserialisasi lalu re-serialisasi hampir selalu mengubah spasi, indentasi, urutan properti JSON, atau escaping karakter Unicode (`\u002B` vs `+`). Perubahan satu spasi saja menghasilkan hash SHA-256 yang sama sekali berbeda sehingga signature yang sah pun akan gagal diverifikasi.

#### Mengapa perbandingan string `==` berbahaya?

Kesalahan kriptografi yang sangat umum adalah membandingkan signature dengan `expectedHex == providedHex` atau `string.Equals(expectedHex, providedHex)`. Operator perbandingan string standar bekerja dengan prinsip *short-circuit*: ia berhenti dan mengembalikan `false` pada karakter pertama yang tidak cocok.

Penyerang yang gigih dapat melakukan **timing attack** dengan mengukur selisih waktu respons dalam skala mikrodetik hingga nanodetik melalui ribuan request untuk menebak byte signature yang benar satu per satu. Untuk menutup celah tersebut, .NET menyediakan `CryptographicOperations.FixedTimeEquals(ReadOnlySpan<byte> left, ReadOnlySpan<byte> right)` yang selalu membandingkan seluruh byte dari awal hingga akhir dalam waktu konstan (constant-time) tanpa berhenti lebih awal.

```csharp
// File: src/Belajar.ResilienceApi/CourierIntegrationService.cs
    private bool VerifySignature(string body, string? providedHex)
    {
        if (string.IsNullOrWhiteSpace(providedHex)) return false;
        byte[] expected = Encoding.UTF8.GetBytes(SignForTest(body));
        byte[] actual = Encoding.UTF8.GetBytes(providedHex);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }
```

Perhatikan juga bahwa endpoint webhook yang gagal memverifikasi signature harus langsung mengembalikan **`401 Unauthorized`** (berformat Problem Details) sebelum menyentuh database atau mengubah state apa pun.

---

### Deduplikasi webhook dan pemrosesan idempotent (`M2-F08`)

Menjamin signature valid saja belum cukup. Sistem webhook pihak ketiga dirancang dengan jaminan pengiriman **at-least-once**: jika server ekspedisi mengirim webhook `wh-001` lalu tidak menerima respons HTTP `2xx` dalam batas waktu mereka (misalnya 3–5 detik), atau terjadi gangguan jaringan di tengah jalan, mereka akan menjadwalkan pengiriman ulang webhook dengan `EventId` dan signature yang persis sama.

Jika endpoint webhook Anda langsung menjalankan mutasi status DO dan memicu pengiriman email ke pelanggan atau pencatatan jurnal setiap kali request datang, maka dua kali pengiriman `wh-001` akan memicu dua kali notifikasi atau bahkan error state transition yang tidak valid.

Solusinya adalah **deduplikasi berdasarkan `EventId`**:

1. Setiap payload webhook membawa pengenal unik per kejadian (`EventId`, misalnya `"wh-001"`).
2. Setelah signature lolos verifikasi `FixedTimeEquals`, layanan memeriksa apakah `EventId` tersebut sudah pernah diproses.
3. Jika **belum ada**, catat `EventId` sebagai sudah diproses dan jalankan pembaruan status DO (`_doStatuses[doNo] = status`), lalu balas `200 OK`.
4. Jika **sudah ada**, lewati pembaruan status (tidak memproses ulang), tetapi **tetap kembalikan `200 OK`** agar server ekspedisi tahu event tersebut sudah diterima dan berhenti mengirim ulang.

Di `CourierIntegrationService` pada proyek `kode/`, deduplikasi disimulasikan memakai `ConcurrentDictionary<string, bool>` secara in-memory karena aplikasi latihan berjalan tanpa database eksternal:

```csharp
// File: src/Belajar.ResilienceApi/CourierIntegrationService.cs
    public bool ProcessWebhook(string eventId, string doNo, string status, string rawBody, string? signatureHex)
    {
        if (!VerifySignature(rawBody, signatureHex))
            throw new UnauthorizedAccessException("Signature webhook tidak valid");

        if (_processedWebhooks.TryAdd(eventId, true))
        {
            _doStatuses[doNo] = status;
            Interlocked.Increment(ref _webhookProcessCount);
            return true;
        }
        return false;
    }
```

Di production (capstone Mini ERP), `ConcurrentDictionary` di memori **tidak cukup** karena isi memori hilang saat container di-restart dan tidak terbagi antar-instance bila aplikasi di-scale menjadi beberapa replika. Di production, `EventId` disimpan di tabel database `ProcessedWebhooks` dengan `PRIMARY KEY` atau `UNIQUE INDEX` pada kolom `(Provider, EventId)` di dalam transaksi database yang sama dengan pembaruan status `DeliveryOrder` (seperti pola idempotent consumer pada [Modul 25](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) dan [Modul 32](../32-messaging-dan-event-driven/README.md)).

## Praktik

Pada bagian praktik ini, kita membedah proyek `ErpResilience.slnx` di folder `kode/`. Berbeda dari environment production yang terhubung ke server ekspedisi sungguhan via `IHttpClientFactory`, proyek ini menggunakan `CourierIntegrationService` sebagai **simulator in-memory offline** agar perilaku retry 3 kali, circuit breaker 50%, verifikasi HMAC-SHA256, dan deduplikasi webhook dapat diuji secara deterministik lewat `dotnet test`.

### Langkah 1 · Memahami struktur project `ErpResilience`

Buka folder `01-aspnet-core/bagian-3-production-ready/33-http-client-integrasi-pihak-ketiga-dan-resilience/kode/`. Struktur berkasnya sengaja dibuat ringkas agar fokus pada pola resilience dan keamanan webhook:

```text
kode/
├── ErpResilience.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.ResilienceApi/
│       ├── Belajar.ResilienceApi.csproj
│       ├── CourierIntegrationService.cs
│       └── Program.cs
└── tests/
    └── Belajar.ResilienceApi.Tests/
        ├── Belajar.ResilienceApi.Tests.csproj
        └── ResilienceIntegrationTests.cs
```

Mari periksa file `.csproj` API utama untuk memastikan target framework dan strictness compiler yang digunakan:

```xml
<!-- File: src/Belajar.ResilienceApi/Belajar.ResilienceApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Proyek ini menargetkan `net10.0` dengan `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` sesuai standar penulisan track ASP.NET Core, sehingga setiap potensi null-reference warning otomatis gagal di waktu kompilasi.

### Langkah 2 · Membedah `CourierIntegrationService`

`CourierIntegrationService` di `src/Belajar.ResilienceApi/CourierIntegrationService.cs` menggabungkan dua peran: simulator panggilan outbound ke ekspedisi (`DispatchToCourier`) dan pemroses webhook masuk (`ProcessWebhook`).

```csharp
// File: src/Belajar.ResilienceApi/CourierIntegrationService.cs
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Belajar.ResilienceApi;

public sealed record DispatchResult(string DeliveryOrderNo, string Status, int AttemptsUsed);

public sealed class CourierIntegrationService
{
    private readonly string _webhookSecret = "jrf-courier-webhook-secret-key";
    private readonly ConcurrentDictionary<string, bool> _processedWebhooks = new();
    private readonly ConcurrentDictionary<string, string> _doStatuses = new();
    private readonly Queue<bool> _window = new();
    private readonly object _cbLock = new();
    private bool _circuitOpen;
    private int _webhookProcessCount;

    public int WebhookProcessCount => Volatile.Read(ref _webhookProcessCount);

    public DispatchResult DispatchToCourier(string doNo, int transientFailuresBeforeSuccess, bool alwaysFail = false)
    {
        lock (_cbLock)
        {
            if (_circuitOpen)
                throw new InvalidOperationException("Circuit breaker ekspedisi terbuka");
        }

        int attempts = 0;
        for (int i = 1; i <= 3; i++)
        {
            attempts = i;
            if (!alwaysFail && i > transientFailuresBeforeSuccess)
            {
                RecordOutcome(true);
                _doStatuses[doNo] = "DISPATCHED";
                return new DispatchResult(doNo, "DISPATCHED", attempts);
            }
        }

        RecordOutcome(false);
        return new DispatchResult(doNo, "FAILED", attempts);
    }

    public bool ProcessWebhook(string eventId, string doNo, string status, string rawBody, string? signatureHex)
    {
        if (!VerifySignature(rawBody, signatureHex))
            throw new UnauthorizedAccessException("Signature webhook tidak valid");

        if (_processedWebhooks.TryAdd(eventId, true))
        {
            _doStatuses[doNo] = status;
            Interlocked.Increment(ref _webhookProcessCount);
            return true;
        }
        return false;
    }

    public string? GetDoStatus(string doNo) => _doStatuses.TryGetValue(doNo, out var st) ? st : null;

    public string SignForTest(string body)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_webhookSecret));
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(body)));
    }

    private bool VerifySignature(string body, string? providedHex)
    {
        if (string.IsNullOrWhiteSpace(providedHex)) return false;
        byte[] expected = Encoding.UTF8.GetBytes(SignForTest(body));
        byte[] actual = Encoding.UTF8.GetBytes(providedHex);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }

    private void RecordOutcome(bool success)
    {
        lock (_cbLock)
        {
            _window.Enqueue(success);
            if (_window.Count > 4) _window.Dequeue();
            if (_window.Count == 4 && _window.Count(ok => !ok) * 2 >= 4)
                _circuitOpen = true;
        }
    }
}
```

Perhatikan beberapa detail implementasi penting pada class ini:

1. **Pengecekan circuit breaker di awal (`DispatchToCourier`):** Sebelum memulai loop retry, service memeriksa `_circuitOpen` di dalam `lock (_cbLock)`. Bila sirkuit terbuka, method langsung melempar `InvalidOperationException` tanpa mencoba melakukan pengiriman sama sekali (*fail fast*).
2. **Loop retry maksimal 3 kali:** Parameter `transientFailuresBeforeSuccess` menyimulasikan kegagalan sementara pada percobaan awal (misalnya `2` kali gagal lalu berhasil pada percobaan ke-3). Hasil akhir setelah rangkaian retry selesai barulah dicatat ke `RecordOutcome(bool success)`.
3. **Sliding window 4 panggilan (`RecordOutcome`):** Queue `_window` menjaga maksimal 4 hasil panggilan terakhir. Begitu jendela penuh (`_window.Count == 4`) dan jumlah kegagalan mencapai `>= 50%` (`_window.Count(ok => !ok) * 2 >= 4`), `_circuitOpen` diset `true`.
4. **Thread-safety:** `_processedWebhooks` dan `_doStatuses` memakai `ConcurrentDictionary`, penghitung `_webhookProcessCount` memakai `Interlocked.Increment` dan `Volatile.Read`, sedangkan antrean jendela circuit breaker dilindungi `lock (_cbLock)` karena `Queue<T>` tidak thread-safe.
5. **Verifikasi HMAC constant-time:** `SignForTest` memakai `HMACSHA256` dan `Convert.ToHexStringLower` (API bawaan .NET 9/10 yang lebih ringkas dibanding `BitConverter.ToString`), lalu `VerifySignature` membandingkan byte hasilnya menggunakan `CryptographicOperations.FixedTimeEquals`.

### Langkah 3 · Mengekspos endpoint di `Program.cs`

Berikutnya, `Program.cs` menghubungkan `CourierIntegrationService` ke tiga endpoint HTTP Minimal API dengan dukungan RFC 9457 [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`AddProblemDetails()`).

```csharp
// File: src/Belajar.ResilienceApi/Program.cs
using System.Text.Json;
using Belajar.ResilienceApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<CourierIntegrationService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/courier/dispatch", (DispatchReq req, CourierIntegrationService svc) =>
{
    try
    {
        return Results.Ok(svc.DispatchToCourier(req.DeliveryOrderNo, req.TransientFailures, req.AlwaysFail));
    }
    catch (InvalidOperationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 503, title: "Circuit breaker terbuka");
    }
});

app.MapPost("/api/v1/courier/webhook", async (HttpRequest http, CourierIntegrationService svc) =>
{
    using var reader = new StreamReader(http.Body);
    string rawBody = await reader.ReadToEndAsync();
    string? sig = http.Headers["X-Signature"].FirstOrDefault();
    var payload = JsonSerializer.Deserialize<WebhookPayload>(rawBody, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;

    try
    {
        bool processed = svc.ProcessWebhook(payload.EventId, payload.DeliveryOrderNo, payload.Status, rawBody, sig);
        return Results.Ok(new { processed, totalProcessed = svc.WebhookProcessCount });
    }
    catch (UnauthorizedAccessException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 401, title: "Webhook unauthorized");
    }
});

app.MapGet("/api/v1/courier/do/{doNo}", (string doNo, CourierIntegrationService svc) =>
    svc.GetDoStatus(doNo) is string st ? Results.Ok(new { doNo, status = st }) : Results.NotFound());

app.Run();

public sealed record DispatchReq(string DeliveryOrderNo, int TransientFailures = 0, bool AlwaysFail = false);
public sealed record WebhookPayload(string EventId, string DeliveryOrderNo, string Status);
public partial class Program;
```

Perhatikan bagaimana endpoint `/api/v1/courier/webhook` membaca `http.Body` sebagai string mentah (`rawBody`) lewat `StreamReader` terlebih dahulu sebelum melakukan `JsonSerializer.Deserialize<WebhookPayload>(rawBody, ...)`. Jika kita langsung mengikat parameter `(WebhookPayload payload, ...)` di Minimal API, ASP.NET Core akan mengonsumsi body stream lebih dulu dan kita kehilangan teks JSON asli yang dibutuhkan untuk verifikasi HMAC. Di bagian akhir file, `public partial class Program;` dideklarasikan agar proyek test dapat memanggil `WebApplicationFactory<Program>`.

### Langkah 4 · Menguji dengan `WebApplicationFactory<Program>`

File `tests/Belajar.ResilienceApi.Tests/ResilienceIntegrationTests.cs` menguji seluruh alur end-to-end melalui server HTTP in-memory milik `Microsoft.AspNetCore.Mvc.Testing`:

```csharp
// File: tests/Belajar.ResilienceApi.Tests/ResilienceIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.ResilienceApi.Tests;

public sealed class ResilienceIntegrationTests
{
    [Fact]
    public async Task RetryCircuitBreakerDanWebhookHmacDeduplikasiBerjalanBenar()
    {
        await using var factory = new WebApplicationFactory<Program>();
        var svc = factory.Services.GetRequiredService<CourierIntegrationService>();
        HttpClient client = factory.CreateClient();

        HttpResponseMessage retryOk = await client.PostAsJsonAsync("/api/v1/courier/dispatch",
            new { deliveryOrderNo = "DO/JRF/001", transientFailures = 2, alwaysFail = false });
        retryOk.EnsureSuccessStatusCode();
        DispatchResult ok = (await retryOk.Content.ReadFromJsonAsync<DispatchResult>())!;
        Assert.Equal("DISPATCHED", ok.Status);
        Assert.Equal(3, ok.AttemptsUsed);

        for (int i = 0; i < 4; i++)
        {
            await client.PostAsJsonAsync("/api/v1/courier/dispatch",
                new { deliveryOrderNo = $"DO/FAIL/{i}", transientFailures = 0, alwaysFail = true });
        }

        HttpResponseMessage openRes = await client.PostAsJsonAsync("/api/v1/courier/dispatch",
            new { deliveryOrderNo = "DO/BLOCKED", transientFailures = 0, alwaysFail = false });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, openRes.StatusCode);

        string json = """{"eventId":"wh-001","deliveryOrderNo":"DO/JRF/001","status":"DELIVERED"}""";
        string sig = svc.SignForTest(json);

        var badReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/courier/webhook")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
        badReq.Headers.Add("X-Signature", "wrong-signature");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(badReq)).StatusCode);

        for (int i = 0; i < 2; i++)
        {
            var goodReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/courier/webhook")
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            };
            goodReq.Headers.Add("X-Signature", sig);
            (await client.SendAsync(goodReq)).EnsureSuccessStatusCode();
        }

        Assert.Equal(1, svc.WebhookProcessCount);
        Assert.Equal("DELIVERED", svc.GetDoStatus("DO/JRF/001"));
    }
}
```

Test ini memverifikasi empat skenario kunci secara berurutan:
1. **Retry berhasil:** `DO/JRF/001` dengan `transientFailures = 2` berhasil menjadi `DISPATCHED` pada percobaan ke-3 (`AttemptsUsed == 3`).
2. **Circuit breaker terbuka:** 4 panggilan gagal beruntun (`alwaysFail = true`) mengisi jendela circuit breaker sehingga panggilan ke-5 (`DO/BLOCKED`) langsung ditolak dengan `503 Service Unavailable`.
3. **Signature webhook salah ditolak:** Mengirim `X-Signature: wrong-signature` ditolak dengan `401 Unauthorized`.
4. **Deduplikasi webhook:** Mengirim payload `wh-001` dengan signature valid sebanyak 2 kali berturut-turut hanya menaikkan `WebhookProcessCount` menjadi `1` dan memperbarui status `DO/JRF/001` menjadi `DELIVERED`.

### Menjalankan dan menguji

Jalankan seluruh integration test dari root repository atau folder `kode/` menggunakan PowerShell:

```powershell
dotnet test 01-aspnet-core\bagian-3-production-ready\33-http-client-integrasi-pihak-ketiga-dan-resilience\kode\ErpResilience.slnx
```

Atau jalankan script verifikasi `uji.ps1` dalam mode `Release`:

```powershell
pwsh -NoProfile -File 01-aspnet-core\bagian-3-production-ready\33-http-client-integrasi-pihak-ketiga-dan-resilience\kode\uji.ps1
```

Hasil yang diharapkan:

```text
Test run for ...\Belajar.ResilienceApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 801 ms - Belajar.ResilienceApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

Tim backend profesional menerapkan standar berikut saat mengintegrasikan ASP.NET Core dengan layanan pihak ketiga:

- **Selalu bungkus integrasi eksternal ke dalam Typed Client:** Gunakan `builder.Services.AddHttpClient<CourierHttpClient>(...)` agar konfigurasi `BaseAddress`, header autentikasi, serialisasi, dan resilience policy terpusat di satu tempat. Hindari memanggil `IHttpClientFactory.CreateClient()` tersebar di banyak service bisnis.
- **Pisahkan `AttemptTimeout` dan `TotalRequestTimeout`:** Tetapkan batas waktu per percobaan yang singkat (misalnya 3–5 detik) dan batas waktu total termasuk retry (misalnya 15 detik). Jangan biarkan `HttpClient.Timeout` default (100 detik) aktif tanpa pengendali resilience karena satu mitra yang hang dapat menghabiskan thread pool.
- **Sertakan header `Idempotency-Key` pada `POST` yang bermutasi:** Gunakan key yang stabil per dokumen bisnis (misalnya `DO/JRF/2026/06/00001` atau ID baris outbox), bukan `Guid.NewGuid()` yang dibuat ulang setiap kali retry berjalan.
- **Kembalikan `200 OK` secepat mungkin di endpoint webhook:** Di endpoint penerima webhook, cukup lakukan tiga hal secara sinkron: baca `rawBody`, verifikasi signature `HMACSHA256` dengan `CryptographicOperations.FixedTimeEquals`, lalu simpan event ke database (dengan `UNIQUE` constraint pada `EventId`) atau masukkan ke antrean/outbox. Jangan lakukan pemrosesan berat (seperti generate PDF atau memanggil API lain) secara sinkron di dalam request webhook karena jika melewati timeout mitra (sering kali 3–5 detik), mitra akan menganggap webhook gagal dan mengirimkannya berulang kali.
- **Dukung rotasi webhook secret dan proteksi replay:** Di production, simpan secret di Secret Manager / Azure Key Vault (bukan hardcode di kode seperti contoh simulasi offline). Bila mitra menyertakan header timestamp (`X-Timestamp`), tolak webhook yang usianya lebih tua dari toleransi tertentu (misalnya 5 menit) untuk mencegah replay attack dari payload lama yang pernah disadap.
- **Pantau metrik circuit breaker dan durasi HTTP eksternal:** `Microsoft.Extensions.Http.Resilience` otomatis memancarkan metrik OpenTelemetry untuk percobaan retry, durasi request, dan transisi state circuit breaker. Pasang alert ketika circuit breaker mitra utama terbuka agar tim operasional segera tahu sebelum keluhan pelanggan menumpuk.

> [!IMPORTANT]
> **Di production:** Pasang `AddStandardResilienceHandler` dengan `AttemptTimeout` sekitar 5 detik, `MaxRetryAttempts = 3` (dengan exponential backoff + jitter), `CircuitBreaker.FailureRatio = 0.5`, serta `TotalRequestTimeout` sekitar 15 detik. Wajibkan `Idempotency-Key` pada setiap panggilan `POST` eksternal yang membuat transaksi atau pengiriman barang, dan simpan `EventId` webhook yang sudah diproses pada tabel persisten ber-unique constraint (`ProcessedWebhooks`) agar aman dari restart maupun multi-instance scaling.

## Kesalahan umum (anti-pattern)

### 1. Membuat `new HttpClient()` di dalam controller atau loop

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/api/v1/courier/dispatch", async (DispatchReq req) =>
{
    using var client = new HttpClient();
    client.BaseAddress = new Uri("https://api.ekspedisi.test");
    var res = await client.PostAsJsonAsync("/dispatches", req);
    return Results.StatusCode((int)res.StatusCode);
});
```

Akibatnya: setiap request HTTP masuk membuka `HttpMessageHandler` dan koneksi TCP baru yang tertahan di status `TIME_WAIT` setelah di-dispose. Di trafik tinggi, aplikasi kehabisan ephemeral port sistem operasi (`SocketException`) dan gagal membuat koneksi keluar ke database maupun layanan lain.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
// Daftarkan Typed Client di Program.cs lewat builder.Services.AddHttpClient<CourierHttpClient>(...)
app.MapPost("/api/v1/courier/dispatch", async (DispatchReq req, CourierHttpClient courier, CancellationToken ct) =>
{
    var result = await courier.DispatchAsync(req, ct);
    return Results.Ok(result);
});
```

### 2. Membandingkan signature webhook dengan `==` atau menghitung hash dari DTO yang di-serialize ulang

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
app.MapPost("/api/v1/courier/webhook", (WebhookPayload payload, HttpRequest http) =>
{
    string reserialized = JsonSerializer.Serialize(payload);
    string expected = ComputeHmacHex(reserialized);
    string? sig = http.Headers["X-Signature"].FirstOrDefault();

    if (expected != sig) // Rentan timing attack + hash sering tidak cocok!
        return Results.Unauthorized();

    return Results.Ok();
});
```

Akibatnya: pertama, `JsonSerializer.Serialize(payload)` hampir pasti berbeda format (spasi, urutan key, casing) dengan JSON mentah dari pengirim sehingga webhook sah ikut ditolak `401`. Kedua, operator `!=` berhenti pada byte pertama yang berbeda sehingga membuka celah timing side-channel attack.

```csharp
// File: src/Belajar.ResilienceApi/CourierIntegrationService.cs
    private bool VerifySignature(string body, string? providedHex)
    {
        if (string.IsNullOrWhiteSpace(providedHex)) return false;
        byte[] expected = Encoding.UTF8.GetBytes(SignForTest(body));
        byte[] actual = Encoding.UTF8.GetBytes(providedHex);
        return expected.Length == actual.Length && CryptographicOperations.FixedTimeEquals(expected, actual);
    }
```

### 3. Mengaktifkan retry otomatis pada `POST` tanpa `Idempotency-Key`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
builder.Services.AddHttpClient<CourierHttpClient>()
    .AddStandardResilienceHandler(); // Retry aktif untuk semua method tanpa Idempotency-Key
```

Akibatnya: jika panggilan `POST /dispatches` mengalami timeout baca setelah server ekspedisi telanjur mencatat order penjemputan, retry otomatis mengirim request `POST` kedua dan ketiga yang menciptakan pengiriman barang ganda.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
public async Task<HttpResponseMessage> SendDispatchAsync(DispatchReq req, CancellationToken ct)
{
    using var message = new HttpRequestMessage(HttpMethod.Post, "/dispatches")
    {
        Content = JsonContent.Create(req)
    };
    // Kunci deterministik per dokumen DO, bukan Guid baru di dalam delegasi retry
    message.Headers.Add("Idempotency-Key", $"dispatch-{req.DeliveryOrderNo}");
    return await _httpClient.SendAsync(message, ct);
}
```

> [!WARNING]
> **Jebakan:** Mengaktifkan retry otomatis pada operasi `POST` ke mitra yang tidak mendukung `Idempotency-Key` dapat menciptakan dua pengiriman barang atau dua tagihan faktur saat terjadi timeout baca. Pastikan kontrak API mitra mendukung idempotency key, atau batasi retry hanya pada metode `GET`/`PUT` yang aman diulang.

### 4. Memproses webhook berulang tanpa deduplikasi `EventId`

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
public bool ProcessWebhookUnsafe(string eventId, string doNo, string status, string rawBody, string? sig)
{
    if (!VerifySignature(rawBody, sig))
        throw new UnauthorizedAccessException("Signature tidak valid");

    // Langsung mutasi status dan kirim notifikasi tanpa mengecek apakah eventId sudah pernah masuk
    _doStatuses[doNo] = status;
    Interlocked.Increment(ref _webhookProcessCount);
    return true;
}
```

Akibatnya: ketika jaringan melambat dan mitra ekspedisi mengirim ulang event `wh-001` tiga kali, sistem Anda memproses mutasi dan menaikkan counter sebanyak tiga kali, yang di sistem nyata berarti pelanggan menerima email konfirmasi berkali-kali atau stok/jurnal terpotong ganda.

```csharp
// File: src/Belajar.ResilienceApi/CourierIntegrationService.cs
    public bool ProcessWebhook(string eventId, string doNo, string status, string rawBody, string? signatureHex)
    {
        if (!VerifySignature(rawBody, signatureHex))
            throw new UnauthorizedAccessException("Signature webhook tidak valid");

        if (_processedWebhooks.TryAdd(eventId, true))
        {
            _doStatuses[doNo] = status;
            Interlocked.Increment(ref _webhookProcessCount);
            return true;
        }
        return false;
    }
```

## Di dunia nyata

Pada operasional mini ERP **PT Jati Rekaan Furnitama** (`JRF`), pengiriman 10 unit meja makan jati `MM-160` dari gudang Jepara ke toko mebel mitra di Jakarta dicatat pada dokumen `DO/JRF/2026/06/00001`. Ketika staf gudang menekan tombol kirim DO, modul Sales/Logistics memanggil API ekspedisi mitra untuk memesan penjemputan dan memperoleh nomor resi. Pada jam sibuk sore hari ketika API mitra mengalami lonjakan trafik, dua kali timeout singkat diatasi otomatis oleh pipeline retry dengan backoff tanpa membuat staf gudang melihat error—dan karena request membawa `Idempotency-Key` berbasis nomor DO, mitra ekspedisi hanya membuat satu resi.

Sebaliknya, jika API mitra mengalami gangguan total (lebih dari 50% panggilan gagal), circuit breaker terbuka dan endpoint langsung mengembalikan `503 Service Unavailable` berformat Problem Details dalam hitungan milidetik. Thread server ERP tetap bebas melayani staf PPIC, Purchasing, dan Accounting yang sedang bekerja di modul lain. Nanti setelah kurir menyerahkan meja makan di Jakarta, server ekspedisi mengirim webhook `DELIVERED` ke `/api/v1/courier/webhook`. Backend **PT Jati Rekaan Furnitama** memverifikasi header `X-Signature` memakai `HMACSHA256` dan `FixedTimeEquals` (`401` bila palsu), lalu mengecek `EventId` pada catatan deduplikasi agar pengulangan webhook dari pihak ekspedisi tidak memicu pembaruan status DO maupun notifikasi ke pelanggan lebih dari satu kali (`M2-F08`).

## Latihan

Seluruh latihan di bawah ini memiliki solusi referensi berupa file C# mandiri (file-based app .NET 10) di folder `solusi/latihan-1/` hingga `solusi/latihan-4/`. Anda dapat menjalankannya langsung dengan perintah `dotnet run .\NamaFile.cs` dari masing-masing subfolder.

1. **[Dasar]** Buatlah `CourierWebhookSigner` (`solusi/latihan-1/CourierWebhookSigner.cs`) yang menghitung signature `HMACSHA256` dalam format lowercase hex dari sebuah JSON payload menggunakan secret `"jrf-webhook-key"`, lalu memverifikasinya dengan `CryptographicOperations.FixedTimeEquals`.
   - *Kriteria selesai:* Verifikasi untuk signature yang cocok bernilai `true`, signature `"0000"` bernilai `false`, dan menjalankan `dotnet run .\CourierWebhookSigner.cs` mencetak `LULUS CourierWebhookSigner`.
2. **[Dasar]** Buatlah `WebhookDeduplicator` (`solusi/latihan-2/WebhookDeduplicator.cs`) yang melacak `EventId` webhook yang sudah diproses sehingga pemanggilan berulang dengan `EventId` yang sama (`"wh-99"`) hanya menaikkan counter pemrosesan satu kali.
   - *Kriteria selesai:* Setelah dua kali memanggil `OnWebhook("wh-99")`, nilai `updates` tepat sama dengan `1` dan `dotnet run .\WebhookDeduplicator.cs` mencetak `LULUS WebhookDeduplicator`.
3. **[Menengah]** Buatlah `ResilienceRetryPipeline` (`solusi/latihan-3/ResilienceRetryPipeline.cs`) yang menjalankan delegasi percobaan maksimal 3 kali saat terjadi kegagalan sementara sebelum melempar exception jika ketiga percobaan tetap gagal.
   - *Kriteria selesai:* Skenario yang baru berhasil pada percobaan ke-3 mengembalikan angka percobaan `3`, dan `dotnet run .\ResilienceRetryPipeline.cs` mencetak `LULUS ResilienceRetryPipeline`.
4. **[Tantangan]** Buatlah `CircuitBreakerGuard` (`solusi/latihan-4/CircuitBreakerGuard.cs`) yang mempertahankan sliding window berisi 4 panggilan terakhir dan membuka sirkuit (`isOpen = true`) begitu rasio kegagalan mencapai `>= 50%` (minimal 2 dari 4 panggilan terakhir gagal).
   - *Kriteria selesai:* Urutan `(true, false, true)` belum membuka sirkuit, panggilan ke-4 bernilai `false` (total 2 gagal dari 4) langsung mengubah `isOpen` menjadi `true`, dan `dotnet run .\CircuitBreakerGuard.cs` mencetak `LULUS CircuitBreakerGuard`.

## Ringkasan

- **Kelola `HttpClient` lewat `IHttpClientFactory` dan Typed Client** untuk menghindari `TIME_WAIT` port exhaustion akibat `new HttpClient()` per request sekaligus tetap mendapat rotasi DNS berkala dari pool `HttpMessageHandler`.
- **Terapkan `Microsoft.Extensions.Http.Resilience` (Polly v8)** lewat `AddStandardResilienceHandler` untuk menggabungkan `AttemptTimeout`, `Retry` (exponential backoff + jitter), `CircuitBreaker`, dan `TotalRequestTimeout` dalam satu pipeline terstruktur.
- **Lindungi `POST` yang bermutasi dengan `Idempotency-Key`** yang deterministik per dokumen bisnis sebelum mengaktifkan retry otomatis, dan batasi retry hanya untuk kegagalan transient (`5xx`, `408`, `429`, `HttpRequestException`, timeout).
- **Verifikasi setiap webhook masuk pada raw body** menggunakan `HMACSHA256` dan `CryptographicOperations.FixedTimeEquals` sebelum melakukan deserialisasi atau mutasi state, dan tolak request tak sah dengan `401 Unauthorized`.
- **Deduplikasi `EventId` webhook (`M2-F08`)** memakai struktur unik persisten di production (atau `ConcurrentDictionary` pada simulator offline `CourierIntegrationService`) agar pengiriman ulang at-least-once dari mitra hanya memutasi DO satu kali dan tetap dibalas `200 OK` cepat.

## Referensi resmi

- [Build resilient HTTP apps in .NET (`Microsoft.Extensions.Http.Resilience`)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Use `IHttpClientFactory` to implement resilient HTTP requests](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/implement-resilient-applications/use-httpclientfactory-to-implement-resilient-http-requests)
- [Guidelines for using `HttpClient`](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [`CryptographicOperations.FixedTimeEquals` API Reference](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals)
- [Polly v8 Official Documentation](https://www.pollydocs.org/)
- [RFC 9457 · Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)

## Checkpoint capstone

Terapkan materi modul ini ke [Capstone Mini ERP Manufaktur — Milestone M2](../../capstone-erp-manufaktur/README.md):

- [ ] Klien HTTP eksternal untuk pengiriman DO ke simulator ekspedisi didaftarkan sebagai Typed Client melalui `IHttpClientFactory` dengan `AddStandardResilienceHandler` (attempt timeout, retry 3x dengan backoff + jitter, circuit breaker, dan total timeout) serta header `Idempotency-Key`.
- [ ] Endpoint webhook ekspedisi (`M2-F08`) membaca raw request body, memverifikasi `X-Signature` (`HMACSHA256`) secara constant-time dengan `CryptographicOperations.FixedTimeEquals`, dan menolak signature tidak valid dengan `401 Unauthorized` berformat Problem Details.
- [ ] Pemrosesan webhook melakukan deduplikasi `EventId` di `ProcessedWebhooks` sehingga webhook duplikat hanya memutasi status Delivery Order satu kali dan integration test lulus via `WebApplicationFactory<Program>`.

---

← [32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [34 · File, dokumen & notifikasi](../34-file-dokumen-dan-notifikasi/README.md) →
