# Modul 34 · File, dokumen & notifikasi

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md), [Modul 32 · Messaging & event-driven](../32-messaging-dan-event-driven/README.md), serta service `azurite` dan `mailpit` dari [infra](../../../infra/README.md)

Pada sistem ERP manufaktur **PT Jati Rekaan Furnitama** (`JRF`), transaksi bisnis tidak berhenti pada baris tabel di SQL Server. Staf Purchasing perlu mengirim dokumen Purchase Order (PO) dalam format PDF ke email supplier (`M2-F09`), Staf Finance perlu mengunggah PDF invoice supplier untuk proses three-way match (`M2-F10`), dan tim PPIC perlu mengimpor ribuan master item baru sekaligus dari spreadsheet Excel tanpa meninggalkan data setengah masuk ketika ada satu baris yang cacat.

Di modul ini Anda akan membangun alur penanganan file, dokumen, dan notifikasi yang siap production: validasi magic-byte dan batas ukuran upload, penyimpanan [object storage](../../../05-lampiran/glosarium.md#object-storage) dengan [signed URL](../../../05-lampiran/glosarium.md#signed-url) berbatas waktu 15 menit berbasis `TimeProvider`, generasi PDF PO dan pengiriman email yang [idempoten](../../../05-lampiran/glosarium.md#idempotency), serta bulk import 1.000 item secara atomik (all-or-nothing). Untuk menjaga integration test tetap cepat dan deterministik tanpa ketergantungan Docker di pipeline CI dasar, project contoh di [`kode/`](kode/README.md) menggunakan implementasi in-memory `ErpDocumentsService` sebagai adapter lokal, sementara setiap bagian konsep menjelaskan padanan adapter production-nya (`Azure.Storage.Blobs` dengan Azurite, ClosedXML, MailKit dengan Mailpit, serta pertimbangan lisensi generator PDF).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menangani upload dan download berbasis [stream](../../../05-lampiran/glosarium.md#stream) di ASP.NET Core sambil memvalidasi batas ukuran payload serta header magic-byte `%PDF-` sebelum file ditulis ke storage.
2. Merancang penyimpanan dokumen di [object storage](../../../05-lampiran/glosarium.md#object-storage) (Azure Blob Storage / Azurite) dengan penamaan key terstruktur dan menerbitkan [signed URL](../../../05-lampiran/glosarium.md#signed-url) berumur 15 menit yang diverifikasi secara constant-time dan dapat diuji dengan `TimeProvider`.
3. Membangun alur pembuatan PDF Purchase Order dan pengiriman email notifikasi yang [idempoten](../../../05-lampiran/glosarium.md#idempotency) sehingga retry dari background job atau message broker tidak mengirim email ganda ke supplier.
4. Mengimplementasikan bulk import master item (1.000 baris) dengan pola validasi dua tahap all-or-nothing yang mengembalikan daftar error per baris dalam format terstruktur tanpa menyimpan sebagian data.
5. Menguji seluruh skenario upload, kedaluwarsa signed URL, deduplikasi email, dan atomisitas bulk import lewat integration test `WebApplicationFactory` dengan `TimeProvider` yang dapat dimajukan.

## Konsep

### Masalah yang diselesaikan

Aplikasi backend yang mengelola file dan dokumen sering gagal di production karena empat masalah klasik. Pertama, endpoint upload hanya memeriksa ekstensi nama file (`.pdf`) atau header `Content-Type` (`application/pdf`). Kedua nilai tersebut berasal dari client dan dapat dipalsukan dengan mudah; seorang penyerang atau pengguna yang keliru bisa mengunggah file HTML, skrip berbahaya, atau executable yang diganti namanya menjadi `invoice.pdf`. Jika file itu kelak disajikan ulang di browser atau diproses oleh parser dokumen, risikonya berkisar dari XSS hingga crash pada worker.

Kedua, developer pemula kerap menyimpan file upload langsung ke folder lokal server (`wwwroot/uploads`) atau menyimpannya sebagai kolom `varbinary(max)` di database transaksional. Penyimpanan di disk lokal langsung rusak begitu aplikasi di-scale menjadi lebih dari satu instance atau berjalan di container yang sifatnya sementara (ephemeral). Sementara itu, menyimpan file PDF puluhan megabyte di SQL Server membengkakkan ukuran backup, menghabiskan buffer pool memory database, dan memperlambat query relasional. Di sisi lain, membuka akses publik ke bucket storage membuat dokumen sensitif seperti invoice dan PO dapat diakses siapa saja yang menebak URL-nya.

Ketiga, notifikasi email yang dikirim langsung di dalam request handler atau consumer tanpa kunci idempotency sangat rentan terhadap duplikasi. Di [Modul 31](../31-background-jobs-dan-scheduling/README.md) dan [Modul 32](../32-messaging-dan-event-driven/README.md), Anda sudah melihat bahwa retry otomatis karena timeout jaringan adalah hal normal. Jika server SMTP sudah menerima email tetapi koneksi terputus sebelum aplikasi menerima respons `250 OK`, percobaan ulang tanpa deduplikasi akan membanjiri kotak masuk supplier dengan puluhan salinan PO yang sama.

Keempat, fitur bulk import Excel/CSV yang menyimpan baris satu per satu di dalam loop `foreach` menciptakan mimpi buruk operasional. Bayangkan tim PPIC mengunggah 1.000 komponen furnitur baru, lalu baris ke-750 memiliki harga negatif atau kode duplikat. Jika 749 baris pertama sudah terlanjur di-commit ke database, tim PPIC tidak bisa sekadar memperbaiki baris ke-750 dan mengunggah ulang file yang sama karena 749 baris awal akan ditolak sebagai duplikat.

### Upload, download streaming, dan validasi magic-byte

Di ASP.NET Core, ada dua cara utama menerima file dari HTTP request: melalui `IFormFile` (untuk form `multipart/form-data`) dan membaca langsung dari `HttpRequest.Body` (atau `PipeReader` via `Request.BodyReader`) untuk upload biner mentah. Keduanya tetap harus memperhatikan manajemen memori. Secara default, Kestrel dan `FormOptions` membatasi ukuran body request (default batas ukuran request body Kestrel sekitar 30 MB, dan `FormOptions.MultipartBodyLengthLimit` default adalah 128 MB). Untuk upload dokumen bisnis seperti invoice PDF, batas wajar misalnya 5 MB sampai 10 MB perlu ditegakkan secara eksplisit dengan `[RequestSizeLimit]` atau konfigurasi `MaxRequestBodySize` agar satu request raksasa tidak menghabiskan bandwidth maupun memori server.

Saat membaca upload, Anda perlu memahami perbedaan antara buffering di memori dan [stream](../../../05-lampiran/glosarium.md#stream). Memanggil `ms.ToArray()` dengan `MemoryStream` cukup praktis untuk payload kecil yang sudah dibatasi ukurannya (misalnya maksimal 5 MB) seperti pada endpoint demo di modul ini, karena kita butuh array byte untuk diperiksa dan disimpan ke dictionary in-memory. Namun untuk file berukuran puluhan atau ratusan megabyte di production, memuat seluruh file ke `MemoryStream` berisiko mendorong alokasi ke Large Object Heap (LOH) dan memicu tekanan Garbage Collector. Di production, Anda sebaiknya menyalin `Stream` langsung ke tujuan (misalnya `BlobClient.UploadAsync(stream)`) setelah memeriksa beberapa byte pertama lewat buffer kecil atau `Stream` yang dapat di-seek/peek.

Begitu pula saat mengirim file ke client pada endpoint download: gunakan `Results.Stream(...)` untuk meneruskan stream dari object storage langsung ke response HTTP tanpa menampung seluruh file di RAM terlebih dahulu, atau `Results.Bytes(...)` hanya ketika payload memang berukuran kecil dan sudah berada di memori.

```mermaid
flowchart LR
    C["Client Upload"] --> LIM{"Ukuran <= Batas Maksimal?"}
    LIM -->|"Tidak"| E413["413 Payload Too Large"]
    LIM -->|"Ya"| MAG{"5 Byte Awal == %PDF-?"}
    MAG -->|"Tidak"| E400["400 Bad Request ProblemDetails"]
    MAG -->|"Ya"| OBJ["Simpan ke Object Storage"]
    OBJ --> SAS["Terbitkan Signed URL TTL 15 Menit"]
```

Mengapa pemeriksaan ekstensi file dan `Content-Type` tidak cukup? Karena browser dan HTTP client hanya mengirim string tersebut sebagai metadata deklaratif. Sebaliknya, **magic-byte** (atau file signature) adalah deretan byte tetap di awal isi file yang ditulis oleh format spesifikasi file tersebut. Menurut spesifikasi PDF, setiap file PDF yang sah diawali dengan 5 byte ASCII `%PDF-` (heksadesimal `25 50 44 46 2D`), biasanya diikuti versi seperti `1.4` atau `1.7`.

Di `ErpDocumentsService.cs`, validasi magic-byte dilakukan sebelum file disentuh lebih jauh:

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public static bool IsValidPdfMagicByte(byte[] data) =>
        data.Length >= 5 && data[0] == (byte)'%' && data[1] == (byte)'P' && data[2] == (byte)'D' && data[3] == (byte)'F' && data[4] == (byte)'-';

    public string UploadInvoicePdf(string invoiceNo, byte[] pdfBytes)
    {
        if (!IsValidPdfMagicByte(pdfBytes))
            throw new ArgumentException("File bukan PDF valid (magic-byte %PDF- gagal)");

        string key = $"invoices/JRF/2026/06/{invoiceNo}.pdf";
        _blobs[key] = pdfBytes;
        return IssueSignedUrl(key);
    }
```

Perhatikan beberapa detail penting pada implementasi di atas dan bagaimana pengembangannya di production:

1. **Pengecekan panjang sebelum indeks:** `data.Length >= 5` mencegah `IndexOutOfRangeException` bila client mengirim body kosong atau file 2 byte.
2. **Keamanan nama file dan path traversal:** Jangan pernah memakai nama file asli dari client (`file.FileName`) sebagai path penyimpanan. Client dapat mengirim `../../appsettings.json` untuk menimpa file sistem. Di sini key dibentuk oleh server dari nomor invoice bisnis (`invoices/JRF/2026/06/{invoiceNo}.pdf`), dan di production nilai `invoiceNo` juga harus disanitasi agar hanya menerima karakter alfanumerik, tanda hubung, atau garis bawah.
3. **Batas validasi magic-byte:** Magic-byte `%PDF-` menyaring file non-PDF yang menyamar (seperti `<html>` atau executable `MZ`), tetapi tidak memindai konten berbahaya di dalam struktur PDF (misalnya JavaScript tersembunyi di dalam PDF atau malware). Untuk dokumen dari pihak eksternal di sistem production berisiko tinggi, tambahkan pemindaian antivirus (seperti ClamAV di container terpisah) sebelum file dinyatakan aman untuk diunduh staf internal.

### Object storage, Azurite, dan signed URL berbatas waktu

Menyimpan file di [object storage](../../../05-lampiran/glosarium.md#object-storage) seperti Azure Blob Storage memisahkan penyimpanan biner tak terstruktur dari database relasional dan dari container aplikasi yang stateless. Setiap file disimpan sebagai object dengan key unik (misalnya `invoices/JRF/2026/06/INV-1.pdf` atau `po/JRF/2026/06/PO-JRF-1.pdf`) dan metadata. Di lingkungan development lokal, kita tidak perlu terhubung ke akun Azure berbayar karena repository ini menyediakan emulator **Azurite** di `infra/` yang mengimplementasikan API Azure Blob Storage secara lokal.

> [!NOTE]
> **Perbedaan implementasi `kode/` dengan adapter live production:** Pada `kode/src/Belajar.FilesNotifApi/ErpDocumentsService.cs`, blob disimpan di `ConcurrentDictionary<string, byte[]> _blobs` dan signed URL ditandatangani dengan `HMACSHA256` lokal agar test berjalan cepat secara offline. Di aplikasi production ASP.NET Core, Anda mengganti lapisan ini dengan package resmi `Azure.Storage.Blobs` (`BlobServiceClient` dan `BlobContainerClient`) yang menunjuk ke Azurite saat development (`UseDevelopmentStorage=true`) dan ke Azure Blob Storage dengan Managed Identity saat production.

Lalu bagaimana cara Staf Finance atau supplier mengunduh PDF tanpa membuat container blob menjadi publik? Jawabannya adalah **signed URL** (di Azure disebut Shared Access Signature / SAS URL). Alur kerjanya bersifat time-bounded:

```mermaid
sequenceDiagram
    participant C as Client Finance
    participant API as ERP API
    participant CLK as TimeProvider
    participant STR as Blob Storage

    C->>API: POST /api/v1/invoices/upload?invoiceNo=INV-1
    API->>STR: Simpan blob invoices/JRF/2026/06/INV-1.pdf
    API->>CLK: Ambil waktu UTC saat ini
    CLK-->>API: t0
    API->>API: Hitung exp = t0 + 15 menit dan HMAC signature
    API-->>C: 200 OK dengan signedUrl
    C->>API: GET signedUrl pada t0 + 5 menit
    API->>CLK: Cek waktu UTC <= exp
    API->>API: Verifikasi signature FixedTimeEquals
    API->>STR: Ambil bytes blob
    STR-->>API: Stream PDF
    API-->>C: 200 OK application/pdf
    C->>API: GET signedUrl pada t0 + 16 menit
    API->>CLK: Cek waktu UTC > exp
    API-->>C: 403 Forbidden ProblemDetails
```

Ada tiga keputusan desain krusial pada mekanisme signed URL di `ErpDocumentsService.cs`:

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public byte[] DownloadSignedBlob(string key, long expUnix, string sig)
    {
        if (_time.GetUtcNow().ToUnixTimeSeconds() > expUnix)
            throw new UnauthorizedAccessException("Signed URL sudah kedaluwarsa melewati 15 menit");

        byte[] expected = Encoding.UTF8.GetBytes(Sign($"{key}|{expUnix}"));
        byte[] actual = Encoding.UTF8.GetBytes(sig);
        if (expected.Length != actual.Length || !CryptographicOperations.FixedTimeEquals(expected, actual))
            throw new UnauthorizedAccessException("Signature URL tidak valid");

        return _blobs[key];
    }

    private string IssueSignedUrl(string key)
    {
        long exp = _time.GetUtcNow().AddMinutes(15).ToUnixTimeSeconds();
        string sig = Sign($"{key}|{exp}");
        return $"/api/v1/blobs/download?key={Uri.EscapeDataString(key)}&exp={exp}&sig={sig}";
    }

    private string Sign(string payload)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_sasSecret));
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload)));
    }
```

Pertama, masa berlaku URL sengaja dibatasi **15 menit**. Jika URL bocor lewat log browser atau diteruskan ke pihak lain, jendela penyalahgunaannya sangat sempit. Kedua, waktu diambil dari abstraksi `TimeProvider` (.NET 8+), bukan `DateTimeOffset.UtcNow`. Di test `FilesNotifIntegrationTests`, kita cukup menggeser `clock.Now = clock.Now.AddMinutes(16)` tanpa `Thread.Sleep` atau `Task.Delay` selama 15 menit! Ketiga, perbandingan signature memakai `CryptographicOperations.FixedTimeEquals`, bukan operator `==`. Perbandingan string biasa berhenti begitu menemukan karakter pertama yang berbeda, yang secara teoretis membuka celah timing side-channel attack untuk menebak signature byte demi byte.

Di Azure Blob Storage production, Anda tidak perlu mengimplementasikan endpoint `/api/v1/blobs/download` sendiri jika client boleh mengunduh langsung dari Azure CDN/Blob endpoint: Anda cukup memanggil `BlobClient.GenerateSasUri(...)` atau **User Delegation SAS** (menggunakan kredensial Entra ID / Managed Identity tanpa menyimpan Account Key statis). Klien kemudian mengunduh langsung dari Blob Storage sehingga traffic biner tidak membebani server API Anda.

### Generasi PDF PO dan notifikasi email idempoten

Pada proses purchasing `PT Jati Rekaan Furnitama` (`M2-F09`), setelah Purchase Order disetujui, backend harus menghasilkan dokumen PDF PO resmi (berisi kop perusahaan, nomor PO, daftar item, kuantitas, harga, dan syarat pembayaran) lalu mengirimkannya ke email supplier.

Dalam ekosistem .NET, pemilihan library generator PDF memiliki implikasi lisensi komersial yang wajib Anda cermati sebelum memasangnya di project perusahaan:

- **QuestPDF:** Sangat populer di .NET karena API fluent C#-nya yang ekspresif dan performa layout-nya yang cepat. Namun sejak rilis 2022.12+, QuestPDF menggunakan model dual-licensing: **gratis (MIT-like Community License)** hanya untuk individu, proyek non-profit/open-source, dan perusahaan dengan pendapatan kotor tahunan di bawah **USD 1 juta**. Perusahaan di atas ambang tersebut wajib membeli lisensi komersial berbayar.
- **iText (iText7 / iText Core):** Menggunakan lisensi **AGPLv3** untuk versi gratisnya, yang mengharuskan Anda membuka source code seluruh aplikasi yang menautkannya jika didistribusikan atau dijalankan sebagai layanan jaringan (kecuali Anda membeli lisensi komersial iText).
- **Alternatif open-source permisif (MIT/BSD) untuk jalur utama:** Anda dapat menggunakan **PDFsharp / MigraDoc** (lisensi MIT), atau merender template HTML/Razor ke PDF melalui **Playwright / PuppeteerSharp** (headless Chromium) jika layout dokumen menuntut CSS kompleks seperti faktur pajak atau PO multi-halaman.

Di `ErpDocumentsService.cs`, generasi PDF disimulasikan dengan menghasilkan byte header PDF yang valid (`%PDF-1.4\n% PURCHASE ORDER {poNo}\n%%EOF\n`) agar pengujian fokus pada kontrak API dan alur penyimpanan blob tanpa ketergantungan native library di mesin CI.

Setelah PDF siap dan tersimpan di blob (`po/JRF/2026/06/{poNo}.pdf`), tantangan berikutnya adalah **pengiriman email yang idempoten**. Untuk pengiriman email di .NET, Microsoft sendiri menyarankan penggunaan library open-source **MailKit** (lisensi MIT) sebagai pengganti `SmtpClient` bawaan .NET yang sudah berstatus obsolete dan tidak mendukung protokol modern secara optimal. Saat development lokal, MailKit diarahkan ke service **Mailpit** (SMTP server lokal + web UI inbox di `infra/`) sehingga tidak ada email nyasar ke alamat sungguhan.

Mengapa pengiriman email wajib idempoten? Perhatikan skenario berikut:

1. Staf Purchasing menekan tombol "Kirim PO" atau worker Outbox ([Modul 32](../32-messaging-dan-event-driven/README.md)) memproses event `PurchaseOrderApproved`.
2. Worker memanggil MailKit untuk mengirim email ke `jati@contoh.id`.
3. SMTP server mengirim email tersebut, tetapi koneksi jaringan putus sebelum aplikasi mencatat status "terkirim".
4. Worker melakukan retry.

Tanpa kunci idempotency, supplier menerima dua, tiga, atau sepuluh email PO yang sama dan bingung apakah itu revisi atau duplikat. Pada `ErpDocumentsService.cs`, hal ini dijaga dengan kunci komposit `PO:{poNo}:{supplierEmail}`:

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public string GenerateAndSendPoPdf(string poNo, string supplierEmail)
    {
        string key = $"po/JRF/2026/06/{poNo}.pdf";
        _blobs[key] = Encoding.UTF8.GetBytes($"%PDF-1.4\n% PURCHASE ORDER {poNo}\n%%EOF\n");
        if (_sentEmails.TryAdd($"PO:{poNo}:{supplierEmail}", true))
            Interlocked.Increment(ref _emailOutboxCount);
        return IssueSignedUrl(key);
    }
```

Di production dengan SQL Server, `_sentEmails.TryAdd(...)` dipetakan menjadi tabel `NotificationOutbox` atau `SentNotifications` dengan **unique constraint** pada kolom `IdempotencyKey` (misalnya `PO:{poNo}:{revision}:{supplierEmail}`). Jika nantinya PO mengalami revisi (revisi ke-2), `revision` masuk ke dalam kunci idempotency sehingga revisi baru tetap terkirim sementara retry untuk revisi yang sama tetap ditahan.

### Bulk import Excel/CSV 1.000 item yang atomik (all-or-nothing)

Tim PPIC di pabrik furnitur tidak menginput 1.000 kode kayu, sekrup, engsel, dan cat finishing satu per satu lewat formulir web. Mereka menyiapkan spreadsheet `.xlsx` (dibaca di .NET menggunakan **ClosedXML** berlisensi MIT, atau **CsvHelper** untuk format CSV) lalu mengunggahnya sekaligus.

Aturan emas bulk import di ERP adalah **all-or-nothing** (atomik) dengan **validasi penuh di tahap pertama**:

1. **Baca dan validasi seluruh 1.000 baris terlebih dahulu:** Jangan berhenti di error pertama (`break`), dan jangan mulai menulis ke database sebelum seluruh baris diperiksa. Mengapa? Jika baris 12, 512, dan 750 sama-sama bermasalah, mengembalikan hanya error baris 12 memaksa pengguna mengunggah ulang file tiga kali. Mengembalikan seluruh daftar `BulkRowError` sekaligus memungkinkan PPIC memperbaiki semua baris dalam satu kali edit.
2. **Deteksi duplikat internal file maupun terhadap database:** Gunakan `HashSet<string>` untuk mendeteksi kode item yang muncul dua kali di dalam file Excel yang sama, lalu cek ke database apakah ada kode yang sudah terdaftar (atau tentukan kebijakan upsert yang eksplisit).
3. **Gunakan tipe `decimal` untuk harga dan kuantitas:** Sesuai standar finansial, `UnitPrice` wajib bertipe `decimal` dan tidak boleh negatif (`row.UnitPrice < 0m`).
4. **Kembalikan HTTP `422 Unprocessable Entity`:** Format JSON request-nya valid (bukan `400 Bad Request` syntax error), tetapi semantik datanya melanggar aturan bisnis.
5. **Commit dalam satu transaksi database:** Jika `errors.Count == 0`, barulah seluruh 1.000 baris disimpan dalam satu transaksi (`BeginTransactionAsync` / `CommitAsync` di EF Core, seperti dipelajari di [Modul 25](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md)). Jika terjadi kegagalan infrastruktur di baris ke-999, `RollbackAsync` memastikan 0 baris masuk.

Berikut implementasi dua tahap pada `ErpDocumentsService.cs`:

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public BulkImportResult ImportItemsAtomic(IReadOnlyList<BulkItemRow> rows)
    {
        var errors = new List<BulkRowError>();
        var seenCodes = new HashSet<string>();

        foreach (BulkItemRow row in rows)
        {
            if (string.IsNullOrWhiteSpace(row.Code) || !seenCodes.Add(row.Code))
                errors.Add(new BulkRowError(row.RowNumber, "Kode item kosong atau duplikat"));
            if (row.UnitPrice < 0m)
                errors.Add(new BulkRowError(row.RowNumber, "Harga tidak boleh negatif"));
        }

        if (errors.Count > 0)
            return new BulkImportResult(false, 0, errors);

        foreach (BulkItemRow row in rows)
            _items[row.Code] = row;

        return new BulkImportResult(true, rows.Count, []);
    }
```

## Praktik

### Langkah 1 · Memahami struktur proyek dan dependency

Project contoh modul ini berada di folder `01-aspnet-core/bagian-3-production-ready/34-file-dokumen-dan-notifikasi/kode/` dengan format solution `.slnx` (.NET 10):

```text
kode/
├── ErpFilesNotif.slnx
├── README.md
├── uji.ps1
├── src/
│   └── Belajar.FilesNotifApi/
│       ├── Belajar.FilesNotifApi.csproj
│       ├── ErpDocumentsService.cs
│       └── Program.cs
└── tests/
    └── Belajar.FilesNotifApi.Tests/
        ├── Belajar.FilesNotifApi.Tests.csproj
        └── FilesNotifIntegrationTests.cs
```

Lihat konfigurasi project API di `Belajar.FilesNotifApi.csproj`. Perhatikan bahwa `<Nullable>enable</Nullable>` dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` aktif untuk menjaga kualitas kode sejak kompilasi.

```xml
<!-- File: src/Belajar.FilesNotifApi/Belajar.FilesNotifApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Project test `Belajar.FilesNotifApi.Tests.csproj` mem-pin versi package secara eksplisit (`Microsoft.AspNetCore.Mvc.Testing` `10.0.15`, `Microsoft.NET.Test.Sdk` `18.12.1`, `xunit` `2.9.3`, `xunit.runner.visualstudio` `3.1.5`) tanpa wildcard versi.

### Langkah 2 · Membangun layanan dokumen dan notifikasi (`ErpDocumentsService`)

Di `ErpDocumentsService.cs`, kita mendefinisikan tiga DTO record untuk bulk import (`BulkItemRow`, `BulkRowError`, `BulkImportResult`) serta layanan `ErpDocumentsService` yang menerima `TimeProvider` melalui constructor injection. Seluruh state in-memory menggunakan koleksi thread-safe (`ConcurrentDictionary` dan `Interlocked.Increment`) karena layanan ini didaftarkan sebagai singleton di `Program.cs` agar test dapat memeriksa `EmailOutboxCount` dan `ImportedItemCount` secara aman.

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Belajar.FilesNotifApi;

public sealed record BulkItemRow(int RowNumber, string Code, string Name, decimal UnitPrice);
public sealed record BulkRowError(int RowNumber, string Message);
public sealed record BulkImportResult(bool Saved, int SavedCount, List<BulkRowError> Errors);

public sealed class ErpDocumentsService
{
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, byte[]> _blobs = new();
    private readonly ConcurrentDictionary<string, BulkItemRow> _items = new();
    private readonly ConcurrentDictionary<string, bool> _sentEmails = new();
    private readonly string _sasSecret = "jrf-blob-sas-signing-secret";
    private int _emailOutboxCount;

    public ErpDocumentsService(TimeProvider time) => _time = time;
    public int EmailOutboxCount => Volatile.Read(ref _emailOutboxCount);
    public int ImportedItemCount => _items.Count;
```

Perhatikan penggunaan `Volatile.Read(ref _emailOutboxCount)` untuk membaca counter yang dimodifikasi oleh `Interlocked.Increment`, serta `_sasSecret` yang di project belajar ini berupa nilai placeholder (di production wajib berasal dari User Secrets / Azure Key Vault, bukan hardcoded di source code).

### Langkah 3 · Mengekspos endpoint HTTP dan Problem Details

`Program.cs` mendaftarkan `TimeProvider.System`, `ErpDocumentsService`, dan `AddProblemDetails()` agar error HTTP mengembalikan format standar RFC 9457 ([Problem Details](../../../05-lampiran/glosarium.md#problem-details)). Empat endpoint Minimal API diekspos untuk mencakup alur upload invoice, pengiriman PDF PO, download blob terotorisasi, dan bulk import item:

```csharp
// File: src/Belajar.FilesNotifApi/Program.cs
using Belajar.FilesNotifApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpDocumentsService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/invoices/upload", async (string invoiceNo, HttpRequest req, ErpDocumentsService svc) =>
{
    using var ms = new MemoryStream();
    await req.Body.CopyToAsync(ms);
    try
    {
        return Results.Ok(new { signedUrl = svc.UploadInvoicePdf(invoiceNo, ms.ToArray()) });
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 400);
    }
});

app.MapPost("/api/v1/purchase-orders/{poNo}/send-pdf", (string poNo, string supplierEmail, ErpDocumentsService svc) =>
    Results.Ok(new { signedUrl = svc.GenerateAndSendPoPdf(poNo, supplierEmail), emailOutboxCount = svc.EmailOutboxCount }));

app.MapGet("/api/v1/blobs/download", (string key, long exp, string sig, ErpDocumentsService svc) =>
{
    try
    {
        return Results.Bytes(svc.DownloadSignedBlob(key, exp, sig), "application/pdf");
    }
    catch (UnauthorizedAccessException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 403);
    }
});

app.MapPost("/api/v1/items/bulk-import", (List<BulkItemRow> rows, ErpDocumentsService svc) =>
{
    BulkImportResult result = svc.ImportItemsAtomic(rows);
    return result.Saved ? Results.Ok(result) : Results.UnprocessableEntity(result);
});

app.Run();

public partial class Program;
```

Baris terakhir `public partial class Program;` diperlukan agar `WebApplicationFactory<Program>` di project test dapat mem-bootstrap aplikasi tanpa akses internal yang terblokir.

### Langkah 4 · Menguji dengan `WebApplicationFactory` dan `TimeProvider`

`FilesNotifIntegrationTests.cs` mendefinisikan `MutableTime` yang mewarisi `TimeProvider`. Di dalam test, `TimeProvider` bawaan diganti lewat `s.RemoveAll<TimeProvider>()` dan `s.AddSingleton<TimeProvider>(clock)`. Satu skenario end-to-end memverifikasi empat kontrak sekaligus:

1. Upload HTML palsu ke `/api/v1/invoices/upload` ditolak dengan `400 Bad Request`.
2. Upload PDF valid (`%PDF-1.4...`) mengembalikan `signedUrl` yang sukses diunduh sebelum 15 menit, lalu mengembalikan `403 Forbidden` saat `clock.Now` digeser +16 menit.
3. Pemanggilan `/api/v1/purchase-orders/PO-JRF-1/send-pdf` dua kali berturut-turut tetap menghasilkan `EmailOutboxCount == 1`.
4. Bulk import 1.000 item dengan baris ke-750 bernilai `-100m` mengembalikan `422 UnprocessableEntity` dan `ImportedItemCount == 0`, sedangkan 1.000 baris valid menyimpan seluruh 1.000 item.

```csharp
// File: tests/Belajar.FilesNotifApi.Tests/FilesNotifIntegrationTests.cs
        await client.PostAsync("/api/v1/purchase-orders/PO-JRF-1/send-pdf?supplierEmail=jati@contoh.id", null);
        await client.PostAsync("/api/v1/purchase-orders/PO-JRF-1/send-pdf?supplierEmail=jati@contoh.id", null);
        Assert.Equal(1, svc.EmailOutboxCount);

        var badRows = Enumerable.Range(1, 1000)
            .Select(i => new BulkItemRow(i, $"ITM-{i:D4}", $"Item {i}", i == 750 ? -100m : 50_000m))
            .ToList();
        HttpResponseMessage badImport = await client.PostAsJsonAsync("/api/v1/items/bulk-import", badRows);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, badImport.StatusCode);
        Assert.Equal(0, svc.ImportedItemCount);
```

### Menjalankan dan menguji

Buka terminal PowerShell di direktori `01-aspnet-core/bagian-3-production-ready/34-file-dokumen-dan-notifikasi`, lalu jalankan test suite:

```powershell
dotnet test kode\ErpFilesNotif.slnx
```

Atau jalankan script verifikasi Release lewat `uji.ps1`:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Hasil yang diharapkan:

```text
Test run for ...\Belajar.FilesNotifApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 755 ms - Belajar.FilesNotifApi.Tests.dll (net10.0)
```

## Konvensi & best practice production

- **Validasi seluruh baris import sebelum menulis ke database:** Kumpulkan seluruh kesalahan dalam `List<BulkRowError>` beserta nomor baris dan nama kolom agar PPIC bisa memperbaiki semua data dalam satu kali unggah, baru jalankan `SaveChangesAsync` di dalam satu transaksi.
- **Batasi ukuran upload di lapisan web server dan middleware:** Pasang `[RequestSizeLimit(5_242_880)]` pada endpoint atau atur `FormOptions.MultipartBodyLengthLimit` agar payload besar ditolak sebelum sempat dialokasikan ke memori.
- **Gunakan penamaan key blob yang deterministik dan terpartisi:** Format seperti `invoices/{companyCode}/{yyyy}/{MM}/{invoiceNo}.pdf` memudahkan audit, lifecycle management (misalnya pemindahan ke Cool/Archive tier setelah 1 tahun), dan isolasi multi-company tanpa pernah mempercayai nama file dari client.
- **Pisahkan generator PDF dan pengiriman email ke background job/outbox:** Endpoint HTTP cukup memvalidasi permintaan, menyimpan event ke tabel Outbox, dan mengembalikan `202 Accepted` atau URL dokumen bila sudah tersedia, sehingga latensi SMTP atau rendering PDF tidak memblokir thread HTTP.

> [!IMPORTANT]
> **Di production:** Gunakan `Azure.Storage.Blobs` yang menunjuk ke Azurite saat development dan Azure Blob Storage dengan Managed Identity (User Delegation SAS) di production tanpa menyimpan Account Key atau SAS secret di kode maupun `appsettings.json`. Untuk PDF, perhatikan batas lisensi komersial QuestPDF (ambang pendapatan kotor tahunan USD 1 juta) atau gunakan alternatif MIT seperti PDFsharp/MigraDoc atau Playwright HTML-to-PDF; gunakan ClosedXML (MIT) untuk `.xlsx` dan MailKit (MIT) dengan Mailpit (dev) untuk SMTP.

## Kesalahan umum (anti-pattern)

### 1. Memvalidasi file upload hanya dari ekstensi atau `Content-Type`

```csharp
// Contoh salah (jangan ditiru)
if (!file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)
    || file.ContentType != "application/pdf")
{
    return Results.BadRequest("Harus PDF");
}
```

Akibatnya: Penyerang atau pengguna dapat mengganti nama file `payload.html` atau `malware.exe` menjadi `invoice.pdf` dan mengirim header `Content-Type: application/pdf`. Endpoint tetap meloloskan file tersebut ke storage internal Anda.

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public static bool IsValidPdfMagicByte(byte[] data) =>
        data.Length >= 5 && data[0] == (byte)'%' && data[1] == (byte)'P' && data[2] == (byte)'D' && data[3] == (byte)'F' && data[4] == (byte)'-';
```

### 2. Membandingkan signature URL dengan `==` dan memakai `DateTime.UtcNow`

```csharp
// Contoh salah (jangan ditiru)
if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > expUnix)
    return Results.Forbid();

string expected = Sign($"{key}|{expUnix}");
if (expected != sig) // rentan timing attack & test harus menunggu 15 menit!
    return Results.Forbid();
```

Akibatnya: Operator `!=` berhenti pada karakter pertama yang tidak cocok sehingga membocorkan informasi waktu pembandingan (timing side-channel), sementara pemanggilan `DateTimeOffset.UtcNow` langsung membuat test kedaluwarsa 15 menit tidak dapat dijalankan secara deterministik.

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
    public byte[] DownloadSignedBlob(string key, long expUnix, string sig)
    {
        if (_time.GetUtcNow().ToUnixTimeSeconds() > expUnix)
            throw new UnauthorizedAccessException("Signed URL sudah kedaluwarsa melewati 15 menit");

        byte[] expected = Encoding.UTF8.GetBytes(Sign($"{key}|{expUnix}"));
        byte[] actual = Encoding.UTF8.GetBytes(sig);
        if (expected.Length != actual.Length || !CryptographicOperations.FixedTimeEquals(expected, actual))
            throw new UnauthorizedAccessException("Signature URL tidak valid");

        return _blobs[key];
    }
```

### 3. Menyimpan baris valid satu per satu di dalam loop bulk import

```csharp
// Contoh salah (jangan ditiru)
foreach (var row in rows)
{
    if (row.UnitPrice < 0m) return Results.UnprocessableEntity("Harga negatif");
    db.Items.Add(new Item(row.Code, row.Name, row.UnitPrice));
    await db.SaveChangesAsync(); // commit per baris!
}
```

Akibatnya: Saat 1.000 item diimpor dan baris ke-750 bernilai negatif, 749 item pertama sudah terlanjur tersimpan permanen di database. Ketika PPIC memperbaiki baris ke-750 dan mengunggah ulang file Excel yang sama, 749 baris pertama gagal karena melanggar unique constraint kode item.

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
        foreach (BulkItemRow row in rows)
        {
            if (string.IsNullOrWhiteSpace(row.Code) || !seenCodes.Add(row.Code))
                errors.Add(new BulkRowError(row.RowNumber, "Kode item kosong atau duplikat"));
            if (row.UnitPrice < 0m)
                errors.Add(new BulkRowError(row.RowNumber, "Harga tidak boleh negatif"));
        }

        if (errors.Count > 0)
            return new BulkImportResult(false, 0, errors);
```

> [!WARNING]
> **Jebakan:** Menyimpan sebagian baris yang valid saat ada baris lain yang error membuat data master setengah jadi di database dan memicu kegagalan beruntun saat file yang sama diunggah ulang setelah diperbaiki. Selalu validasi 100% baris terlebih dahulu sebelum membuka atau men-commit transaksi database.

### 4. Mengirim email notifikasi tanpa kunci idempotency

```csharp
// Contoh salah (jangan ditiru)
await smtpClient.SendAsync(mimeMessage); // dikirim ulang setiap kali job/HTTP retry
```

Akibatnya: Ketika worker background job melakukan retry karena timeout jaringan atau user menekan tombol kirim dua kali karena koneksi lambat, supplier menerima beberapa email PO identik untuk transaksi yang sama, merusak kredibilitas sistem ERP di mata vendor.

```csharp
// File: src/Belajar.FilesNotifApi/ErpDocumentsService.cs
        if (_sentEmails.TryAdd($"PO:{poNo}:{supplierEmail}", true))
            Interlocked.Increment(ref _emailOutboxCount);
```

## Di dunia nyata

Di **PT Jati Rekaan Furnitama** (`JRF`), alur dokumen dan notifikasi berjalan lintas tiga divisi setiap hari. Saat pabrik di Jepara membuka lini produksi baru untuk kontrak furnitur hotel, tim PPIC menyiapkan 1.000 master item baru (kayu jati grade A, MDF tahan lembap, engsel soft-close, hingga kode bahan finishing) dalam satu file Excel. Jika baris ke-512 memiliki harga negatif atau baris ke-750 punya kode duplikat, API bulk import menolak seluruh batch dengan `422 Unprocessable Entity` dan menampilkan daftar nomor baris yang bermasalah. Tidak ada data master setengah jadi yang perlu dibersihkan manual oleh admin database; setelah PPIC memperbaiki file tersebut, seluruh 1.000 item tersimpan rapi dalam satu transaksi.

Di sisi pembelian dan keuangan, ketika Staf Purchasing menerbitkan PO untuk supplier kayu di Jawa Tengah, sistem menghasilkan PDF PO (`PO/JRF/2026/06/00001`), menyimpannya ke Azure Blob Storage dengan path terstruktur, dan mengirim email lewat MailKit dengan kunci idempotency `PO:{poNo}:{supplierEmail}` sehingga gangguan jaringan di gudang Surabaya tidak pernah menyebabkan pengiriman ganda. Selanjutnya, saat supplier mengirimkan tagihan, Staf Finance mengunggah PDF invoice tersebut; sistem memeriksa magic-byte `%PDF-` untuk memastikan dokumen sah dan menerbitkan signed URL berumur 15 menit agar auditor atau manajer keuangan dapat meninjau dokumen secara aman untuk proses three-way match tanpa membuka akses publik ke storage perusahaan.

## Latihan

Keempat latihan berikut tersedia sebagai program C# ringkas berbasis file tunggal (.NET 10) di folder `solusi/latihan-1` hingga `solusi/latihan-4`. Jalankan masing-masing dengan `dotnet run .\NamaFile.cs` dari dalam folder latihannya.

1. **[Dasar]** Verifikasi header magic-byte PDF (`InvoiceMagicByteCheck` di [`solusi/latihan-1/`](solusi/latihan-1/README.md)) — buat fungsi `IsPdf(byte[] b)` yang memastikan panjang array minimal 5 byte dan diawali `%PDF-`, lalu uji dengan payload PDF valid serta payload HTML XSS palsu.
   - *Kriteria selesai:* Menjalankan `dotnet run .\InvoiceMagicByteCheck.cs` di folder `solusi/latihan-1` mencetak `LULUS InvoiceMagicByteCheck` tanpa exception.
2. **[Menengah]** Validasi dan penyimpanan bulk import 1.000 item atomik (`AtomicBulkItemImporter` di [`solusi/latihan-2/`](solusi/latihan-2/README.md)) — implementasikan fungsi `Import` yang mengecek seluruh 1.000 baris terlebih dahulu, menolak penyimpanan jika baris ke-512 bernilai negatif, dan menyimpan seluruh 1.000 kode hanya jika semua baris valid.
   - *Kriteria selesai:* Menjalankan `dotnet run .\AtomicBulkItemImporter.cs` di folder `solusi/latihan-2` mencetak `LULUS AtomicBulkItemImporter` dengan 0 item tersimpan saat batch gagal dan 1.000 item tersimpan saat batch valid.
3. **[Menengah]** Penandatanganan dan verifikasi kedaluwarsa signed URL 15 menit (`BlobSasUrlSigner` di [`solusi/latihan-3/`](solusi/latihan-3/README.md)) — bangun fungsi `IsValidAt(DateTimeOffset now)` terhadap `exp` yang ditetapkan 15 menit sejak `t0`, lalu verifikasi bahwa menit ke-14 masih valid dan menit ke-16 sudah kedaluwarsa.
   - *Kriteria selesai:* Menjalankan `dotnet run .\BlobSasUrlSigner.cs` di folder `solusi/latihan-3` mencetak `LULUS BlobSasUrlSigner`.
4. **[Tantangan]** Deduplikasi pengiriman email PO (`PoEmailDeduplicator` di [`solusi/latihan-4/`](solusi/latihan-4/README.md)) — implementasikan `SendPoEmail(string key)` menggunakan `HashSet<string>` agar pemanggilan ganda dengan kunci `"PO:JRF:00001"` hanya menambah counter pengiriman tepat satu kali.
   - *Kriteria selesai:* Menjalankan `dotnet run .\PoEmailDeduplicator.cs` di folder `solusi/latihan-4` mencetak `LULUS PoEmailDeduplicator`.

## Ringkasan

- Validasi upload PDF wajib memeriksa ukuran maksimal dan magic-byte `%PDF-` di awal stream sebelum menyentuh storage, bukan mengandalkan ekstensi `.pdf` atau header `Content-Type`.
- Penyimpanan dokumen biner dipisahkan ke object storage (Azurite di lokal, Azure Blob Storage di production) dengan key terstruktur yang dibentuk server dan diakses lewat signed URL berbatas waktu (TTL 15 menit).
- Verifikasi signed URL harus menggunakan `CryptographicOperations.FixedTimeEquals` untuk mencegah timing attack dan `TimeProvider` agar batas waktu kedaluwarsa dapat diuji seketika di integration test.
- Pengiriman PDF Purchase Order melalui email wajib memakai kunci idempotency per dokumen dan penerima agar retry job tidak memicu spam ke supplier; perhatikan lisensi komersial QuestPDF/iText sebelum dipakai di production.
- Bulk import 1.000 item Excel/CSV harus menerapkan pola all-or-nothing: validasi seluruh baris lebih dulu untuk mengumpulkan semua `BulkRowError` (`422 Unprocessable Entity`), lalu commit ke database hanya jika 0 error.

## Referensi resmi

- [Upload files in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads)
- [Azure Blob Storage client library for .NET (`Azure.Storage.Blobs`) — Microsoft Learn](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-quickstart-blobs-dotnet)
- [Create a user delegation SAS for a container or blob with .NET — Microsoft Learn](https://learn.microsoft.com/en-us/azure/storage/blobs/sas-service-create-dotnet)
- [TimeProvider class (`System.TimeProvider`) — Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/api/system.timeprovider)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
- [QuestPDF License & Pricing](https://www.questpdf.com/license/)
- [ClosedXML Documentation (MIT License)](https://docs.closedxml.io/)
- [MailKit GitHub Repository (MIT License)](https://github.com/jstedfast/MailKit)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md):

- [ ] `M2-F09`: Generasi PDF Purchase Order dan pengiriman email ke supplier secara idempoten (MailKit/Mailpit), serta bulk import dan export master item 1.000 baris Excel (ClosedXML) yang bersifat atomik (all-or-nothing).
- [ ] `M2-F10`: Upload PDF invoice supplier dengan validasi magic-byte `%PDF-` dan batas ukuran, penyimpanan di Blob Storage / Azurite, serta penerbitan signed URL berumur 15 menit untuk peninjauan three-way match.
- [ ] Integration test dengan `WebApplicationFactory` dan `TimeProvider` lulus untuk skenario penolakan non-PDF (`400`), kedaluwarsa signed URL (`403`), deduplikasi email PO, dan atomisitas bulk import (`422` vs `200`).

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) →
