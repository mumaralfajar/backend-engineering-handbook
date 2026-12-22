# Modul 47 — Integrasi Layanan Indonesia di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md)

Di sistem ERP **PT Jati Rekaan Furnitama**, transaksi tidak berhenti di database internal. Saat bagian keuangan mem-posting invoice penjualan ke pelanggan Pengusaha Kena Pajak (PKP), sistem wajib menerbitkan faktur pajak yang terhubung ke Coretax DJP melalui Penyedia Jasa Aplikasi Perpajakan (PJAP). Saat utang supplier jatuh tempo, bagian finance mengirim batch pembayaran lewat koneksi bank host-to-host yang menuntut jaminan keaslian pengirim dan perlindungan duplikasi. Pada ranah kesehatan, integrasi SATUSEHAT Kementerian Kesehatan memperkenalkan tantangan serupa: autentikasi OAuth 2.0 dan perlindungan data pribadi (PII) pada resource HL7 FHIR R4.

Modul ini membedah ketiga pola tersebut di ASP.NET Core (.NET 10). Proyek [kode/ErpIndo.slnx](kode/ErpIndo.slnx) berjalan sebagai **simulasi lokal terisolasi** (`simulationMode = true`) dengan penyimpanan in-memory tanpa memanggil API DJP, PJAP, SATUSEHAT, atau bank sungguhan. Pemisahan ini memudahkan Anda menguji kontrak HTTP, kriptografi, dan jalur kegagalan secara deterministik sebelum memasang adapter jaringan nyata.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memvalidasi identitas pajak NPWP 16 digit, NITKU 22 digit, serta kode transaksi faktur pajak DJP (`01`–`09`) sebelum dokumen dikirim ke PJAP, sekaligus menerapkan kalkulasi PPN sesuai skema PMK 131/2024 pada kasus DPP Nilai Lain.
2. Merancang alur pengiriman faktur pajak asinkron berbasis [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) agar gangguan pada PJAP tidak memblokir posting invoice, serta memodelkan perbaikan faktur `Rejected` dengan `SubmissionId` baru.
3. Membedakan identifier bisnis (NIK) dari logical resource ID (`Patient.id`) pada integrasi HL7 FHIR R4 dan menjelaskan mengapa penempatan NIK mentah di URL melanggar model referensi FHIR serta membocorkan PII.
4. Mengimplementasikan autentikasi integritas pesan host-to-host menggunakan [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 atas payload kanonik beserta perbandingan waktu konstan (`CryptographicOperations.FixedTimeEquals`).
5. Menegakkan [idempotency](../../../05-lampiran/glosarium.md#idempotency) pada endpoint batch pembayaran supplier dengan menyimpan fingerprint payload per `BatchId`, mengembalikan `200 OK` untuk replay identik, dan menolak konflik payload dengan `409 Conflict` berformat [Problem Details](../../../05-lampiran/glosarium.md#problem-details) ([RFC 9457](../../../05-lampiran/glosarium.md#rfc-9457)).
6. Menguji seluruh kontrak integrasi tersebut secara otomatis memakai `WebApplicationFactory<Program>` dan membedakan batas simulasi in-memory dari kebutuhan adapter production.

## Konsep

### Masalah yang diselesaikan

Integrasi eksternal di Indonesia jarang gagal karena sintaks HTTP; kegagalan production biasanya muncul akibat asumsi arsitektur yang keliru di batas sistem:

1. **Ketergantungan sinkron dan aturan pajak dinamis.** Memanggil PJAP secara sinkron di dalam transaksi posting invoice membuat gangguan Coretax langsung melumpuhkan operasional penjualan. Selain itu, hardcoding kode transaksi `04` atau tarif PPN tunggal memicu penolakan faktur atau salah pungut pajak.
2. **Kebocoran PII lewat kontrak referensi.** Pada platform FHIR R4 seperti SATUSEHAT, menaruh NIK mentah di URL (`Patient/3273010101900001`) melanggar model referensi server sekaligus menyebarkan PII ke access log reverse proxy, telemetry, dan cache HTTP.
3. **Manipulasi payload dan pengiriman ganda.** Hash SHA-256 polos tanpa secret tidak membuktikan asal pengirim batch pembayaran host-to-host. Tanpa fingerprint idempotency, retry jaringan juga berisiko menggandakan pembayaran atau menerima `BatchId` lama dengan nominal berbeda.

Ketiga integrasi ini sebaiknya ditempatkan di balik [anti-corruption layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) agar model dan kode error eksternal tidak mencemari domain inti ERP.

```mermaid
flowchart LR
    INV["Posting Invoice PKP"] --> OUT["Outbox Faktur Pajak"]
    OUT --> PJAP["PJAP Simulator (Kode 01-09)"]
    PJAP -->|Approved| OK["Faktur Terbit"]
    PJAP -->|Rejected: NITKU invalid| REJ["Perbaiki dan Resubmit SubmissionId Baru"]
    AP["Utang Supplier"] --> CAN["Kanonisasi dan HMAC-SHA256"]
    CAN --> H2H["Endpoint Batch H2H"]
    H2H -->|Payload identik| RPL["200 OK (replayed: true)"]
    H2H -->|Payload berbeda| CNF["409 Conflict (Problem Details)"]
```

Perhatikan satu catatan arsitektur penting sejak awal: diagram di atas menampilkan **target arsitektur production** untuk pengiriman PJAP (melalui tabel outbox persisten dan worker terpisah), sedangkan proyek latihan `kode/ErpIndo.slnx` memadatkan logika validasi dan state ke `ConcurrentDictionary` in-memory agar dapat dijalankan instan tanpa infrastruktur database.

### e-Faktur, Coretax DJP, dan integrasi asinkron via PJAP

**NPWP** 16 digit dan **NITKU** 22 digit menggantikan format NPWP 15 digit lama dan NPWP cabang pada Coretax DJP. **NITKU** tersusun dari 16 digit NPWP diikuti 6 digit nomor urut tempat kegiatan usaha. Validasi panjang dan digit di backend ERP tidak menggantikan validasi DJP, tetapi memangkas round trip yang pasti gagal dan mempercepat umpan balik ke staf pajak.

Pemilihan **kode transaksi faktur pajak** (`01`–`09`) tidak boleh diasumsikan selalu `04` untuk semua invoice PKP. Kode `04` khusus untuk **DPP Nilai Lain**, misalnya pengali `11/12` dari harga jual dengan tarif `12%` (efektif `11%`) pada skenario PMK 131/2024. Penyerahan tertentu seperti barang mewah memakai kode `01`, sedangkan fasilitas PPN tidak dipungut atau dibebaskan memakai kode `07` atau `08` (PPN `0%`). Sesuai aturan capstone (`BR-25`) dan rujukan prioritas PER-11/PJ/2025: `07`/`08` didahulukan atas pemungut PPN `02`/`03`, dan keduanya mengalahkan `04`.

Tabel berikut merangkum perlakuan kode transaksi di simulator `CoretaxPjapService`:

| Kode | Makna pada simulasi | `dppDasar` | Tarif | Efektif |
|---|---|---|---|---|
| `04` | DPP Nilai Lain (PMK 131/2024) | `DppIdr * 11 / 12` | `12%` | `11%` |
| `01` | Tarif penuh atas DPP | `DppIdr` | `12%` | `12%` |
| `07`, `08` | Fasilitas PPN tidak dipungut/dibebaskan | `DppIdr` | `0%` | `0%` |
| `02`, `03`, `05`, `06`, `09` | Valid DJP, belum beraturan khusus di simulator | `DppIdr` | `12%` | `12%` (placeholder) |

> [!NOTE]
> Ketentuan pajak sering berubah. Angka `11/12 × 12%` di atas adalah angka edukasi berdasarkan publikasi DJP. Di production, simpan tarif, pengali, pembulatan, dan kode transaksi sebagai konfigurasi bertanggal efektif — bukan konstanta di source code.

Perhatikan pula perbedaan pembulatan: `CoretaxPjapService` memakai `decimal` dengan `Math.Round(..., 2, MidpointRounding.AwayFromZero)` agar pecahan `11m / 12m` tampak jelas di pengujian, sedangkan capstone `BR-24` membulatkan ke rupiah penuh (`0` desimal) per baris. Memusatkan aturan pembulatan mencegah selisih satu rupiah antara invoice, jurnal PPN Keluaran, dan faktur pajak (`BR-26`).

Berikut implementasi nyata `CoretaxPjapService` di `kode/src/Belajar.IndoApi/Program.cs`:

```csharp
// File: src/Belajar.IndoApi/Program.cs
public sealed class CoretaxPjapService
{
    private static readonly HashSet<string> ValidDjpTransactionCodes =
        ["01", "02", "03", "04", "05", "06", "07", "08", "09"];

    private readonly ConcurrentDictionary<string, string> _submissions = new();

    public IResult Submit(CoretaxSubmitRequest req)
    {
        if (!ValidDjpTransactionCodes.Contains(req.TransactionCode))
        {
            return Results.BadRequest(new { status = "Rejected", reason = "Kode transaksi faktur pajak DJP tidak valid (gunakan 01-09)." });
        }
        if (req.Npwp16.Length != 16 || !req.Npwp16.All(char.IsDigit))
        {
            return Results.BadRequest(new { status = "Rejected", reason = "NPWP harus 16 digit" });
        }
        if (req.Nitku22.Length != 22 || !req.Nitku22.All(char.IsDigit))
        {
            _submissions[req.SubmissionId] = "Rejected";
            return Results.UnprocessableEntity(new
            {
                submissionId = req.SubmissionId,
                status = "Rejected",
                reason = "NITKU harus 22 digit",
            });
        }
        if (!_submissions.TryAdd(req.SubmissionId, "Approved"))
        {
            return Results.Conflict(new { error = "SubmissionId sudah pernah dikirim" });
        }

        // Simulasi PMK 131/2024:
        // Kode 04 (DPP Nilai Lain): DPP = 11/12 * harga jual, tarif PPN 12% (efektif 11%).
        // Kode 01 (umum/barang mewah pada skenario terkait): tarif 12% penuh atas DPP.
        decimal dppDasar = req.TransactionCode == "04"
            ? Math.Round(req.DppIdr * 11m / 12m, 2, MidpointRounding.AwayFromZero)
            : req.DppIdr;
        decimal ppnRate = req.TransactionCode is "07" or "08" ? 0m : 0.12m;
        decimal ppnIdr = Math.Round(dppDasar * ppnRate, 2, MidpointRounding.AwayFromZero);

        return Results.Accepted($"/api/indo/coretax/{req.SubmissionId}", new
        {
            simulationMode = true,
            taxCode = req.TransactionCode,
            invoiceNo = req.InvoiceNo,
            submissionId = req.SubmissionId,
            status = "Approved",
            dppDasarIdr = dppDasar,
            ppnIdr,
        });
    }
}
```

Tiga cabang respons pada `CoretaxPjapService` mencerminkan semantik berbeda:

- **Input struktural salah** (kode di luar `01`–`09` atau NPWP bukan 16 digit): `400 Bad Request` tanpa mengunci `SubmissionId`.
- **Penolakan semantik `Nitku22`**: mencatat `_submissions[req.SubmissionId] = "Rejected"` lalu mengembalikan `422 Unprocessable Entity`. Karena ID lama sudah terpakai, pengiriman ulang dengan ID yang sama ditolak `409 Conflict` — staf pajak harus memakai `SubmissionId` baru setelah memperbaiki NITKU agar jejak audit tidak tertimpa.
- **Berhasil diterima**: `202 Accepted` dengan header `Location` sebagai kontrak asinkron. Di sistem nyata, status final diterima lewat [webhook](../../../05-lampiran/glosarium.md#webhook)/callback atau polling.

Batasan simulasi ini perlu dicatat: `_submissions` memakai `TryAdd` in-memory tanpa menyimpan fingerprint payload dan langsung menandai `Approved`. Di production, faktur `Rejected` dikirim ulang dengan `SubmissionId` baru, sedangkan faktur yang sudah `Approved` hanya boleh dikoreksi lewat faktur pajak pengganti atau pembatalan.

### Mini-lab SATUSEHAT: OAuth2 client credentials dan referensi FHIR R4

Mini-lab ini melatih pola integrasi **SATUSEHAT** Kemenkes yang relevan bagi klinik kesehatan kerja atau mitra medis perusahaan. Autentikasinya memakai [OAuth 2.0](../../../05-lampiran/glosarium.md#oauth-2-0) `client_credentials`: backend menukar `client_id` dan `client_secret` ke authorization server untuk mendapat Bearer token berumur pendek, bukan API key statis. Di production, cache token tersebut sampai mendekati waktu kedaluwarsa secara aman terhadap race condition. Di simulasi `SatusehatFhirService`, `Bearer sim-satusehat-{orgId}` hanya placeholder lokal tanpa memanggil server Kemenkes.

Prinsip utamanya pada **HL7 FHIR R4** adalah memisahkan dua jenis identitas:

- **Business identifier (`Patient.identifier`)**: NIK pasien disimpan dengan `system: "https://fhir.kemkes.go.id/id/nik"`.
- **Logical resource ID (`Patient.id`)**: pengenal teknis acak milik server FHIR (misalnya `pat-9f31c2e4...`) yang dipakai di URL resource.

Pada `Encounter`, `subject.reference` wajib merujuk ke `Patient/{patientResourceId}` — bukan `Patient/{nik}`. Menaruh NIK di URL melanggar spesifikasi referensi FHIR R4 dan membocorkan PII (dilindungi UU PDP) ke access log proxy, tracing, serta dashboard monitoring. Bila logical ID belum diketahui saat transaksi bundle, gunakan *logical reference* (`Reference.identifier`).

```mermaid
sequenceDiagram
    participant App as ERP / Klinik Client
    participant Auth as OAuth2 Token Endpoint (Simulasi)
    participant Fhir as FHIR R4 Server (Simulasi)
    App->>Auth: POST client_id + client_secret (client_credentials)
    Auth-->>App: Access Token Bearer berumur pendek
    App->>Fhir: Cari/Daftar Patient (NIK di Patient.identifier)
    Fhir-->>App: Patient.id = pat-xxxx (logical resource ID)
    App->>Fhir: POST Encounter (subject.reference = Patient/pat-xxxx)
    Fhir-->>App: 200 OK Encounter tersimpan tanpa NIK di URL
```

Di `kode/src/Belajar.IndoApi/Program.cs`, `SatusehatFhirService` memetakan NIK ke logical resource ID konsisten:

```csharp
// File: src/Belajar.IndoApi/Program.cs
public sealed class SatusehatFhirService
{
    // Simulasi registry FHIR lokal: memetakan NIK bisnis ke logical resource ID Patient.
    private readonly ConcurrentDictionary<string, string> _patientIdsByNik = new();

    public object CreateEncounter(SatusehatEncounterRequest req)
    {
        string patientResourceId = _patientIdsByNik.GetOrAdd(
            req.PatientNik,
            _ => $"pat-{Guid.NewGuid():N}");

        var token = $"Bearer sim-satusehat-{req.OrgId}";
        var patientResource = new
        {
            resourceType = "Patient",
            id = patientResourceId,
            identifier = new[] { new { system = "https://fhir.kemkes.go.id/id/nik", value = req.PatientNik } },
            name = new[] { new { text = req.PatientName } },
        };
        // Encounter.subject.reference wajib merujuk ke logical ID Patient, BUKAN NIK (PII) di URL path.
        var encounterResource = new
        {
            resourceType = "Encounter",
            status = "in-progress",
            subject = new { reference = $"Patient/{patientResourceId}" },
            serviceProvider = new { reference = $"Organization/{req.OrgId}" },
        };
        return new
        {
            simulationMode = true,
            tokenIssued = token,
            patient = patientResource,
            encounter = encounterResource,
        };
    }
}
```

Perhatikan satu detail trade-off pada `ConcurrentDictionary<string, string>` ini: untuk simulasi lokal tanpa database, NIK dipakai sebagai key dictionary di memori proses dan dikembalikan utuh di body JSON respons `patient.identifier`. Di sistem production yang menyimpan mapping NIK ke `Patient.id`, penyimpanan sebaiknya terenkripsi atau memakai [blind index](../../../05-lampiran/glosarium.md#blind-index) terpisah, serta membatasi siapa saja yang boleh memanggil endpoint pembacaan resource `Patient` lengkap.

### Pembayaran supplier host-to-host: kanonisasi, HMAC-SHA256, dan idempotency 409

Saat membayar puluhan supplier bahan baku sekaligus, staf finance mengirim satu **batch host-to-host** (H2H) dari ERP ke bank. Pengiriman dana ini butuh tiga jaminan terpisah: **autentisitas/integritas pesan** ([signature](../../../05-lampiran/glosarium.md#signature)), **representasi kanonik** lintas locale/serializer, dan **idempotency berbasis fingerprint**.

**SHA-256 polos tidak cukup** karena tanpa secret, penyerang yang mengubah `500000.00` menjadi `999000.00` bisa menghitung ulang hash baru. **HMAC-SHA256** (RFC 2104) mengikat pesan dengan shared secret sehingga payload hasil modifikasi selalu gagal diverifikasi tanpa `H2H:HmacSecret`.

| Mekanisme | Deteksi korupsi | Autentikasi pengirim | Non-repudiation | Penggunaan umum |
|---|---|---|---|---|
| SHA-256 polos | Ya | Tidak | Tidak | Checksum file publik / fingerprint internal |
| HMAC-SHA256 | Ya | Ya (shared secret) | Terbatas | Webhook/H2H antar-dua sistem dengan rotasi kunci |
| RSA / ECDSA | Ya | Ya (public/private key) | Ya | Standar antar-institusi (mis. SNAP BI) |

Pada implementasi `HostToHostBatchService`, lihat bagaimana kanonisasi dibangun secara ketat sebelum di-hash:

```csharp
// File: src/Belajar.IndoApi/Program.cs
public sealed class HostToHostBatchService
{
    private sealed record BatchEntry(string Fingerprint, BatchResult Payload);
    public sealed record BatchResult(string BatchId, int LineCount, decimal TotalIdr, string HmacSha256, bool Replayed);

    private readonly byte[] _hmacSecret;
    private readonly ConcurrentDictionary<string, BatchEntry> _batches = new();

    public HostToHostBatchService(IConfiguration configuration)
    {
        string secret = configuration["H2H:HmacSecret"]
            ?? throw new InvalidOperationException("Konfigurasi H2H:HmacSecret wajib diisi.");
        _hmacSecret = Encoding.UTF8.GetBytes(secret);
    }

    public static string Canonicalize(HostToHostBatchRequest req) =>
        $"{req.BatchId}|" + string.Join(
            ";",
            req.Lines.Select((l, idx) =>
                string.Create(CultureInfo.InvariantCulture, $"{idx}:{l.SupplierCode}:{l.BankAccount}:{l.AmountIdr:F2}")));

    public string ComputeHmacHex(HostToHostBatchRequest req)
    {
        byte[] canonicalBytes = Encoding.UTF8.GetBytes(Canonicalize(req));
        return Convert.ToHexStringLower(HMACSHA256.HashData(_hmacSecret, canonicalBytes));
    }

    public bool VerifyBatchHmac(HostToHostBatchRequest req, string providedHmacHex)
    {
        try
        {
            byte[] actual = Convert.FromHexString(ComputeHmacHex(req));
            byte[] provided = Convert.FromHexString(providedHmacHex);
            return actual.Length == provided.Length && CryptographicOperations.FixedTimeEquals(actual, provided);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public IResult CreateOrGetBatch(HostToHostBatchRequest req)
    {
        string canonical = Canonicalize(req);
        string fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));
        string hmac = ComputeHmacHex(req);
        decimal total = req.Lines.Sum(l => l.AmountIdr);

        var created = new BatchEntry(
            fingerprint,
            new BatchResult(req.BatchId, req.Lines.Count, total, hmac, Replayed: false));

        BatchEntry existing = _batches.GetOrAdd(req.BatchId, created);
        if (!string.Equals(existing.Fingerprint, fingerprint, StringComparison.Ordinal))
        {
            return Results.Problem(
                type: "urn:erp:h2h-idempotency-conflict",
                title: "Conflict",
                detail: $"BatchId '{req.BatchId}' sudah pernah dipakai dengan payload berbeda (F05).",
                statusCode: StatusCodes.Status409Conflict);
        }

        bool replayed = !ReferenceEquals(existing, created);
        return Results.Ok(existing.Payload with { Replayed = replayed });
    }
}
```

Di `HostToHostBatchService`, ada empat detail teknis penting:

- **Fail-fast secret**: constructor melempar `InvalidOperationException` bila `H2H:HmacSecret` kosong agar aplikasi tidak berjalan dengan secret lemah.
- **Kanonisasi deterministik**: `CultureInfo.InvariantCulture`, format `:F2`, dan indeks `idx` mencegah perbedaan locale (`500000,00` vs `500000.00`) maupun pengubahan urutan baris merusak tanda tangan.
- **Constant-time check**: `CryptographicOperations.FixedTimeEquals` mencegah *timing side-channel attack* dibanding operator `==`; `FormatException` pada hex rusak mengembalikan `false`, bukan `500`.
- **Idempotency `409 Conflict`**: `GetOrAdd` menyimpan fingerprint `SHA256` per `BatchId`. Replay identik mengembalikan `200 OK` (`replayed: true`), sedangkan payload berbeda mengembalikan `409 Conflict` berformat Problem Details (`urn:erp:h2h-idempotency-conflict`) sesuai F05.

Batasan simulasi: endpoint ini menghasilkan HMAC dan belum memvalidasi header signature atau timestamp masuk (mis. penolakan replay > 5 menit). Pada endpoint production, verifikasi keduanya wajib dijalankan di awal pipeline.

## Praktik

Pada bagian ini kita menelusuri seluruh isi project `kode/ErpIndo.slnx`, memeriksa konfigurasi, kontrak HTTP, dan integration test, lalu menjalankan seluruh pengujian secara lokal menggunakan PowerShell. Tidak ada service Docker, SQL Server, maupun koneksi internet ke server regulator yang dibutuhkan untuk menjalankan modul ini karena semua integrasi berjalan sebagai simulasi lokal terisolasi.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi project

Susunan folder kode modul ini terdiri dari satu project web minimal API dan satu project test xUnit yang memakai format solution `.slnx` milik .NET modern:

```text
kode/
├── ErpIndo.slnx
├── uji.ps1
├── src/
│   └── Belajar.IndoApi/
│       ├── Belajar.IndoApi.csproj
│       └── Program.cs
└── tests/
    └── Belajar.IndoApi.Tests/
        ├── Belajar.IndoApi.Tests.csproj
        └── IndoIntegrationTests.cs
```

Kedua file `.csproj` menargetkan `net10.0`, mengaktifkan `<Nullable>enable</Nullable>`, dan menyalakan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` agar peringatan compiler (termasuk potensi null dereference) langsung memutus proses build sejak awal. Pada project test, seluruh versi package di-pin secara eksplisit tanpa wildcard:

```xml
<!-- File: tests/Belajar.IndoApi.Tests/Belajar.IndoApi.Tests.csproj -->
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
    <ProjectReference Include="..\..\src\Belajar.IndoApi\Belajar.IndoApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Perhatikan bahwa project utama `Belajar.IndoApi.csproj` tidak memerlukan package pihak ketiga sama sekali — seluruh kebutuhan HTTP minimal API, `ProblemDetails`, `HMACSHA256`, `SHA256`, dan `CryptographicOperations` sudah tersedia langsung di BCL dan framework ASP.NET Core 10.

### Langkah 2 · Memetakan endpoint minimal API dan kontrak DTO

Buka `kode/src/Belajar.IndoApi/Program.cs` bagian atas. Di sini ketiga layanan simulasi didaftarkan sebagai `Singleton` agar state in-memory (`ConcurrentDictionary`) bertahan di sepanjang umur host saat test dijalankan, dan `AddProblemDetails()` mengaktifkan dukungan format standar RFC 9457 untuk respons error seperti `409 Conflict`:

```csharp
// File: src/Belajar.IndoApi/Program.cs
using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<CoretaxPjapService>();
builder.Services.AddSingleton<SatusehatFhirService>();
builder.Services.AddSingleton<HostToHostBatchService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/indo/coretax/submit", (CoretaxSubmitRequest req, CoretaxPjapService svc) =>
    svc.Submit(req));

app.MapPost("/api/indo/satusehat/encounter", (SatusehatEncounterRequest req, SatusehatFhirService svc) =>
    Results.Ok(svc.CreateEncounter(req)));

app.MapPost("/api/indo/h2h/batch", (HostToHostBatchRequest req, HostToHostBatchService svc) =>
    svc.CreateOrGetBatch(req));

app.Run();

public partial class Program;

public sealed record CoretaxSubmitRequest(
    string InvoiceNo,
    string SubmissionId,
    string Npwp16,
    string Nitku22,
    decimal DppIdr,
    string TransactionCode = "04");

public sealed record SatusehatEncounterRequest(string PatientNik, string PatientName, string OrgId);

public sealed record HostToHostBatchRequest(string BatchId, List<SupplierPaymentLine> Lines);

public sealed record SupplierPaymentLine(string SupplierCode, string BankAccount, decimal AmountIdr);
```

Deklarasi `public partial class Program;` di bawah `app.Run()` penting karena top-level statements secara default menghasilkan class `internal Program`. Dengan menjadikannya `public partial`, `WebApplicationFactory<Program>` dari assembly test dapat meng-boot aplikasi langsung di memori tanpa perlu file `Startup.cs` lama.

Perlu diperhatikan pula default parameter `TransactionCode = "04"` pada `CoretaxSubmitRequest`. Di konteks capstone ERP PT Jati Rekaan Furnitama, furnitur kayu bukan barang mewah sehingga transaksi PKP umumnya memakai DPP Nilai Lain `04`. Namun seperti ditekankan pada bagian Konsep, bila sistem Anda melayani jenis penyerahan beragam (misalnya ekspor, fasilitas PPN, atau barang mewah), default tersebut sebaiknya dihapus dan diganti dengan penentuan kode eksplisit dari aturan pajak per baris/transaksi agar caller tidak tanpa sadar mengirim kode `04` pada transaksi yang seharusnya berkode `01`, `07`, atau `08`.

### Langkah 3 · Menelusuri kontrak HTTP dan perilaku runtime ketiga endpoint

Sebelum menjalankan test, mari kita ringkas pemetaan status code HTTP yang dikembalikan oleh ketiga endpoint agar Anda mudah men-debug apabila terjadi kegagalan kontrak:

| Endpoint | Kondisi skenario | HTTP Status | Catatan perilaku |
|---|---|---|---|
| `POST /api/indo/coretax/submit` | Kode transaksi di luar `01`–`09` atau `Npwp16` bukan 16 digit | `400 Bad Request` | Ditolak sebelum state `SubmissionId` dicatat |
| `POST /api/indo/coretax/submit` | `Nitku22` bukan 22 digit | `422 Unprocessable Entity` | `SubmissionId` dicatat sebagai `Rejected` |
| `POST /api/indo/coretax/submit` | `SubmissionId` pernah dikirim sebelumnya | `409 Conflict` | Menolak duplikasi maupun kirim ulang dengan ID lama |
| `POST /api/indo/coretax/submit` | Valid (`04`, `01`, dll.) | `202 Accepted` | Menyertakan `dppDasarIdr`, `ppnIdr`, dan `simulationMode: true` |
| `POST /api/indo/satusehat/encounter` | Request encounter valid | `200 OK` | `patient.identifier` menyimpan NIK; `encounter.subject.reference` memakai `Patient/{id}` |
| `POST /api/indo/h2h/batch` | `BatchId` baru | `200 OK` | `replayed: false`, menghasilkan `hmacSha256` 64 karakter hex |
| `POST /api/indo/h2h/batch` | `BatchId` sama, payload kanonik identik | `200 OK` | `replayed: true`, mengembalikan hasil pertama |
| `POST /api/indo/h2h/batch` | `BatchId` sama, payload kanonik berbeda | `409 Conflict` | Mengembalikan Problem Details `urn:erp:h2h-idempotency-conflict` |

Perlu diingat bahwa `HostToHostBatchService` mewajibkan konfigurasi `H2H:HmacSecret`. Jika Anda menjalankan project web secara manual lewat `dotnet run` tanpa mengisi environment variable `H2H__HmacSecret` (atau User Secrets), aplikasi akan langsung berhenti saat service di-resolve dengan `InvalidOperationException` — perilaku *fail-fast* yang memang kita inginkan.

### Langkah 4 · Menjalankan integration test dengan `WebApplicationFactory`

Pada `kode/tests/Belajar.IndoApi.Tests/IndoIntegrationTests.cs`, class `IndoTestFactory` menyuntikkan konfigurasi `H2H:HmacSecret` khusus pengujian lewat `AddInMemoryCollection`. Pendekatan ini memastikan secret test tidak pernah tertinggal di `appsettings.json` yang ikut ter-deploy.

```csharp
// File: tests/Belajar.IndoApi.Tests/IndoIntegrationTests.cs
public sealed class IndoTestFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["H2H:HmacSecret"] = "test-only-h2h-shared-secret-32b!",
            });
        });
    }
}
```

Dua method `[Fact]` di `IndoIntegrationTests` menguji seluruh skenario kritis:

1. `CoretaxMemvalidasiKodeTransaksiNitkuDanResubmit` memverifikasi penolakan kode transaksi `"99"` (`400 Bad Request`), penolakan NITKU `"123"` (`422 Unprocessable Entity`), penerimaan kode `"04"` atas `dppIdr = 1_200_000m` (`dppDasarIdr = 1_100_000m`, `ppnIdr = 132_000m`, efektif 11%), dan penerimaan kode `"01"` atas `dppIdr = 1_000_000m` (`ppnIdr = 120_000m`, tarif penuh 12%).
2. `SatusehatMemakaiLogicalIdDanH2hMenegakkanHmacSertaIdempotency409` memverifikasi bahwa `encounter.subject.reference` bernilai `Patient/{patientId}` dan tidak pernah memuat substring NIK `3273010101900001`. Setelah itu test mengirim batch `BATCH-01`, mengecek panjang HMAC-SHA256 64 karakter hex, memastikan `VerifyBatchHmac` menolak payload yang dimodifikasi dari `500_000m` menjadi `999_000m`, mengecek replay identik (`200 OK`, `replayed: true`), dan mengecek konflik `BatchId` dengan payload berbeda (`409 Conflict`).

```csharp
// File: tests/Belajar.IndoApi.Tests/IndoIntegrationTests.cs
        // Verifikasi HMAC menolak payload yang dimodifikasi
        var h2hSvc = _factory.Services.GetRequiredService<HostToHostBatchService>();
        Assert.True(h2hSvc.VerifyBatchHmac(req1, hmac));
        var tamperedReq = new HostToHostBatchRequest(
            "BATCH-01",
            [new SupplierPaymentLine("SUP-1", "123456", 999_000m)]);
        Assert.False(h2hSvc.VerifyBatchHmac(tamperedReq, hmac));

        // Replay payload identik -> 200 OK (replayed = true)
        var replayRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", req1);
        Assert.Equal(HttpStatusCode.OK, replayRes.StatusCode);
        Assert.True((await replayRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("replayed").GetBoolean());

        // BatchId sama dengan payload berbeda -> 409 Conflict
        var conflictRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", tamperedReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
```

### Menjalankan dan menguji

Dari direktori modul `01-aspnet-core/bagian-6-integrasi/47-integrasi-layanan-indonesia`, jalankan skrip uji resmi menggunakan PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Belajar.IndoApi -> ...\kode\src\Belajar.IndoApi\bin\Release\net10.0\Belajar.IndoApi.dll
  Belajar.IndoApi.Tests -> ...\kode\tests\Belajar.IndoApi.Tests\bin\Release\net10.0\Belajar.IndoApi.Tests.dll
Test run for ...\Belajar.IndoApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 976 ms - Belajar.IndoApi.Tests.dll (net10.0)
LULUS ErpIndo.slnx
```

Jika Anda ingin menjalankan server API secara interaktif untuk mencoba request langsung dengan `Invoke-RestMethod` di terminal terpisah, sediakan placeholder secret lewat environment variable (ganti hanya untuk sesi lokal Anda; jangan commit secret sungguhan):

```powershell
$env:H2H__HmacSecret = "ganti-dengan-secret-lokal-minimal-32-byte"
dotnet run --project .\kode\src\Belajar.IndoApi\Belajar.IndoApi.csproj
```

Lalu di jendela PowerShell lain, kirim contoh faktur pajak kode `04` dan periksa respons JSON-nya:

```powershell
$body = @{
    invoiceNo = "INV-2026-0001"
    submissionId = "SUB-LOCAL-001"
    npwp16 = "1234567890123456"
    nitku22 = "1234567890123456789012"
    dppIdr = 1200000
    transactionCode = "04"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/indo/coretax/submit" -ContentType "application/json" -Body $body
```

Sesuaikan port HTTP pada URI dengan alamat yang dicetak `dotnet run` (biasanya `http://localhost:5xxx`).

## Konvensi & best practice production

Ketika memindahkan ketiga pola simulasi ini dari proyek pembelajaran ke backend production PT Jati Rekaan Furnitama, tim backend profesional menerapkan konvensi berikut:

- **Pisahkan boundary eksternal melalui interface adapter.** Bungkus pemanggilan PJAP, SATUSEHAT, dan bank H2H di balik interface aplikasi seperti `IPjapClient`, `ISatusehatClient`, dan `IBankH2hClient`. Konfigurasi DI memilih implementasi simulator saat development/CI dan implementasi `HttpClient` ber-resilience saat staging/production tanpa mengubah kode domain.
- **Gunakan outbox transaksional dan kebijakan resilience.** Simpan baris permintaan pengiriman faktur pajak (`TaxInvoiceSubmission`) dalam transaksi database yang sama dengan posting invoice penjualan. Background worker kemudian membaca outbox tersebut dan memanggil PJAP memakai `Microsoft.Extensions.Http.Resilience` (timeout eksplisit, [retry](../../../05-lampiran/glosarium.md#retry) dengan exponential backoff + jitter, serta [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker)) agar lonjakan latensi atau gangguan PJAP tidak menghabiskan thread pool. Pesan yang gagal melewati batas retry dipindahkan ke antrean dead-letter/review manual untuk ditangani staf pajak.
- **Simpan aturan pajak sebagai data konfigurasi bertanggal efektif.** Jangan meng-hardcode tarif `12%` atau rasio `11/12` di controller atau service. Simpan `EffectiveFrom`, `EffectiveTo`, `TransactionCode`, `DppMultiplier`, `VatRate`, dan `RoundingMode` di database atau konfigurasi yang diaudit, sehingga perubahan regulasi tidak menuntut kompilasi ulang seluruh service.
- **Amankan webhook callback secara ketat.** Untuk callback status `Approved`/`Rejected` dari PJAP atau notifikasi pembayaran dari bank, verifikasi tanda tangan HMAC atas *raw body* bytes sebelum deserialisasi JSON, periksa header timestamp untuk menahan replay lintas waktu, simpan event idempotent berdasarkan `EventId` atau `SubmissionId`, dan balas `200 OK` cepat sebelum menjalankan pekerjaan berat di background.
- **Redaksi PII dan data pajak pada logging serta telemetry.** Pasang penyaringan pada structured logging dan OpenTelemetry sehingga NIK, NPWP lengkap, nomor rekening bank, token OAuth2, dan `H2H:HmacSecret` tidak pernah muncul di log teks maupun `ProblemDetails`. Gunakan [correlation ID](../../../05-lampiran/glosarium.md#correlation-id) untuk menelusuri alur dari invoice hingga respons PJAP tanpa mencetak payload sensitif.
- **Kelola rotasi kunci HMAC tanpa downtime.** Dukung pengenal versi kunci (`keyId`) pada header request agar ketika `H2H:HmacSecret` dirotasi berkala di Azure Key Vault atau Secret Manager, sistem masih dapat memverifikasi tanda tangan dengan kunci lama selama jendela transisi sebelum menonaktifkannya.

> [!IMPORTANT]
> **Di production:** Selalu kirim faktur pajak ke PJAP secara asinkron lewat [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) atau queue dengan retry eksponensial agar gangguan jaringan eksternal tidak menggagalkan transaksi penjualan di ERP. Simpan secret HMAC host-to-host dan `client_secret` OAuth2 di Secret Manager atau Key Vault (gunakan User Secrets hanya saat development lokal), jangan pernah di `appsettings.json` yang di-commit.

> [!CAUTION]
> **Keamanan:** Perlakukan NIK dan informasi pasien FHIR sebagai data pribadi yang dilindungi UU PDP. Jangan pernah menempatkan NIK di URL path, query string, nama metrik Prometheus/OpenTelemetry, atau pesan error publik `ProblemDetails`. Untuk data yang perlu dicari persis tanpa membuka plaintext, pertimbangkan kolom [blind index](../../../05-lampiran/glosarium.md#blind-index) terpisah dengan kunci HMAC khusus.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang paling sering muncul saat tim mengimplementasikan integrasi pajak, kesehatan, dan bank host-to-host di ASP.NET Core.

### 1. Memanggil PJAP secara sinkron di dalam transaksi posting invoice

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
await using var tx = await db.Database.BeginTransactionAsync(ct);
db.SalesInvoices.Add(invoice);
await db.SaveChangesAsync(ct);

// Menahan lock transaksi database sambil menunggu jaringan eksternal PJAP!
var pjapRes = await httpClient.PostAsJsonAsync("https://pjap.example.com/efaktur", payload, ct);
pjapRes.EnsureSuccessStatusCode();
await tx.CommitAsync(ct);
```

Akibatnya: saat PJAP melambat 10 detik atau mengalami downtime, connection pool SQL Server terkuras habis, lock baris transaksi penjualan menahan pengguna lain, dan setiap timeout PJAP me-rollback invoice penjualan sah yang barangnya sudah keluar dari gudang. Bahkan skenario lebih buruk dapat terjadi: PJAP sudah menerima dan menerbitkan faktur pajak, tetapi respons HTTP terputus sebelum `CommitAsync()`, memicu ketidaksinkronan antara buku besar ERP dan DJP.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
await using var tx = await db.Database.BeginTransactionAsync(ct);
db.SalesInvoices.Add(invoice);
db.TaxInvoiceOutbox.Add(new TaxInvoiceOutboxMessage(invoice.Id, newSubmissionId, payloadJson));
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
// Worker terpisah membaca outbox, mengirim ke PJAP dengan retry + circuit breaker, lalu memperbarui status.
```

### 2. Memakai kode transaksi `04` untuk semua invoice PKP tanpa validasi

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
var ppn = Math.Round(dppIdr * 0.11m, 2); // Hardcode tarif efektif & abaikan kode transaksi DJP
var payload = new { invoiceNo, taxCode = "04", dppIdr, ppn };
```

Akibatnya: faktur untuk penyerahan berkode `01`, transaksi pemungut PPN (`02`/`03`), atau penyerahan berfasilitas PPN (`07`/`08`) salah terkirim sebagai kode `04` dengan perhitungan PPN yang keliru. Saat regulasi tarif atau pengali DPP Nilai Lain berubah, pengembang terpaksa mencari angka `0.11m` yang tersebar di puluhan file.

```csharp
// File: src/Belajar.IndoApi/Program.cs
        if (!ValidDjpTransactionCodes.Contains(req.TransactionCode))
        {
            return Results.BadRequest(new { status = "Rejected", reason = "Kode transaksi faktur pajak DJP tidak valid (gunakan 01-09)." });
        }
// ...
        decimal dppDasar = req.TransactionCode == "04"
            ? Math.Round(req.DppIdr * 11m / 12m, 2, MidpointRounding.AwayFromZero)
            : req.DppIdr;
        decimal ppnRate = req.TransactionCode is "07" or "08" ? 0m : 0.12m;
        decimal ppnIdr = Math.Round(dppDasar * ppnRate, 2, MidpointRounding.AwayFromZero);
```

Pada sistem production, pindahkan juga pemetaan tarif dan pengali per kode transaksi tersebut ke konfigurasi bertanggal efektif.

### 3. Mengirim ulang `SubmissionId` atau `BatchId` lama setelah payload diperbaiki

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
var corrected = failedRequest with { Nitku22 = "1234567890123456789012" };
// SubmissionId tidak diganti! Masih memakai "SUB-1" yang sudah Rejected.
await pjapClient.SubmitAsync(corrected);
```

Akibatnya: server PJAP atau bank mengenali ID tersebut sebagai duplikat atau konflik idempotency (`409 Conflict`) sehingga perbaikan NITKU maupun koreksi nominal batch ditolak terus-menerus. Di sisi audit, mengizinkan server menimpa payload di balik ID yang sama juga berbahaya karena menghilangkan jejak dokumen mana yang sebenarnya ditolak.

```csharp
// Pseudo-code, tidak untuk dijalankan (benar)
var corrected = failedRequest with
{
    SubmissionId = $"SUB-{Guid.NewGuid():N}",
    Nitku22 = "1234567890123456789012",
};
// Simpan tautan parent submission ID untuk jejak audit percobaan ulang.
await pjapClient.SubmitAsync(corrected);
```

> [!WARNING]
> **Jebakan:** Menggunakan ulang `SubmissionId` atau `BatchId` yang sama setelah payload diubah karena penolakan `NITKU` atau koreksi nominal akan dianggap duplikat atau konflik (`409`) oleh sistem PJAP atau bank dan menolak perbaikan Anda. Selalu bedakan *retry jaringan atas payload identik* (pakai ID sama) dari *resubmit pasca-perbaikan data* (terbitkan ID baru).

### 4. Menaruh NIK mentah sebagai ID resource di URL FHIR R4

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
var encounter = new
{
    resourceType = "Encounter",
    status = "in-progress",
    subject = new { reference = $"Patient/{req.PatientNik}" },
};
```

Akibatnya: permintaan melanggar kontrak referensi HL7 FHIR R4 karena server mengira string 16 digit NIK adalah logical resource ID, dan setiap panggilan `GET`/`PUT`/`POST` ke path tersebut menuliskan NIK penduduk ke access log proxy, APM, serta riwayat telemetry.

```csharp
// File: src/Belajar.IndoApi/Program.cs
        // Encounter.subject.reference wajib merujuk ke logical ID Patient, BUKAN NIK (PII) di URL path.
        var encounterResource = new
        {
            resourceType = "Encounter",
            status = "in-progress",
            subject = new { reference = $"Patient/{patientResourceId}" },
            serviceProvider = new { reference = $"Organization/{req.OrgId}" },
        };
```

### 5. Memakai SHA-256 polos atau operator `==` untuk verifikasi batch host-to-host

```csharp
// Pseudo-code, tidak untuk dijalankan (salah)
string hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(rawPayload)));
bool isValid = hash == providedHash;
```

Akibatnya: penyerang yang mengubah nominal atau nomor rekening supplier dapat menghitung ulang hash SHA-256 baru tanpa memerlukan secret apa pun, dan perbandingan string `==` membocorkan informasi kecocokan karakter demi karakter melalui variasi waktu eksekusi.

```csharp
// File: src/Belajar.IndoApi/Program.cs
    public string ComputeHmacHex(HostToHostBatchRequest req)
    {
        byte[] canonicalBytes = Encoding.UTF8.GetBytes(Canonicalize(req));
        return Convert.ToHexStringLower(HMACSHA256.HashData(_hmacSecret, canonicalBytes));
    }

    public bool VerifyBatchHmac(HostToHostBatchRequest req, string providedHmacHex)
    {
        try
        {
            byte[] actual = Convert.FromHexString(ComputeHmacHex(req));
            byte[] provided = Convert.FromHexString(providedHmacHex);
            return actual.Length == provided.Length && CryptographicOperations.FixedTimeEquals(actual, provided);
        }
        catch (FormatException)
        {
            return false;
        }
    }
```

## Di dunia nyata

Pada operasional **PT Jati Rekaan Furnitama** di Jepara dan gudang Surabaya, posting invoice ke pelanggan toko mebel dan proyek hotel tetap berjalan walau PJAP lambat atau maintenance Coretax. Outbox `TaxInvoiceSubmission` mengirim faktur pajak berkode sesuai dengan NPWP 16 digit dan NITKU 22 digit; faktur dengan NITKU keliru masuk antrean `Rejected` untuk diperbaiki lalu di-resubmit dengan `SubmissionId` baru. Setiap malam, job rekonsiliasi (`BR-26`) mencocokkan DPP dan PPN antara invoice, jurnal PPN Keluaran, dan faktur `Approved`.

Untuk pembayaran bahan baku (kayu jati, mahoni, hardware), finance mengirim batch H2H terkanonisasi `InvariantCulture` dengan HMAC-SHA256 (atau signature asimetris bank mitra) dan `BatchId` unik. Retry jaringan aman tanpa pembayaran ganda, sementara perubahan nominal pada `BatchId` lama langsung ditolak `409 Conflict`. Jika **CV Rotan Rekaan** aktif, kredensial PJAP dan bank dipisahkan per perusahaan. Pola SATUSEHAT FHIR R4 yang sama berlaku bila klinik K3 internal atau mitra medis perusahaan bertukar data pasien via OAuth 2.0 dan logical ID.

## Latihan

Kerjakan 4 latihan mandiri berikut tanpa melihat folder `solusi/`. Setiap file solusi adalah single-file C# program yang dapat dijalankan langsung menggunakan `dotnet run <NamaFile>.cs` pada .NET 10. Setelah selesai, bandingkan pendekatan Anda dengan folder `solusi/latihan-N/`.

1. **[Dasar] Coretax NPWP & NITKU Validator** — Tulis fungsi validasi format NPWP 16 digit dan NITKU 22 digit (hanya karakter digit, tanpa spasi atau tanda baca) yang harus lulus sebelum faktur pajak dikirim ke PJAP. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-1\CoretaxNpwpNitkuValidator.cs` mencetak `LULUS CoretaxNpwpNitkuValidator` (dan implementasi Anda menerima `"1234567890123456"` / `"1234567890123456789012"` sambil menolak input pendek seperti `"123"` / `"999"`).
2. **[Menengah] PJAP Resubmit State Machine** — Buat state machine pengiriman faktur pajak yang menyimpan status per `SubmissionId`, menandai payload dengan NITKU tidak valid sebagai `Rejected`, menolak pemakaian ulang `SubmissionId` lama sebagai `DUPLICATE`, dan mengizinkan pengiriman ulang menggunakan `SubmissionId` baru hingga `Approved`. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-2\PjapResubmitStateMachine.cs` mencetak `LULUS PjapResubmitStateMachine`, dengan `SUB-1` (invalid) -> `Rejected`, `SUB-1` (retry) -> `DUPLICATE`, dan `SUB-2` (valid) -> `Approved`.
3. **[Menengah] SATUSEHAT FHIR R4 Builder** — Bentuk objek JSON resource FHIR R4 `Patient` (meletakkan NIK di `identifier` bersistem `https://fhir.kemkes.go.id/id/nik` dan logical ID terpisah di `id`) serta `Encounter` yang mengisi `subject.reference` dengan `Patient/{patientResourceId}`. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-3\SatusehatFhirBuilder.cs` mencetak `LULUS SatusehatFhirBuilder`, dengan JSON akhir memuat `Patient/{patientResourceId}` dan memastikan `encounter.subject.reference` tidak mengandung NIK `3273010101900001`.
4. **[Tantangan] Host-to-Host Batch HMAC & Idempotency Conflict** — Implementasikan perhitungan HMAC-SHA256 atas payload batch kanonik memakai shared secret serta pelacakan fingerprint SHA-256 per `BatchId` untuk menegakkan replay `200` dan konflik payload `409`. (Catatan: walaupun nama file dan README di folder solusi menyebut checksum SHA-256, implementasi aktual di `HostToHostBatchChecksum.cs` sudah menggabungkan `HMACSHA256` untuk autentisitas pesan dan `SHA256` untuk fingerprint idempotency.) Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-4\HostToHostBatchChecksum.cs` mencetak `LULUS HostToHostBatchChecksum`, menghasilkan HMAC 64 karakter hex yang berubah saat nominal bergeser `1.00` rupiah, mengembalikan `200` untuk submit awal dan replay identik, serta `409` saat `BatchId` sama dipakai dengan payload berbeda.

## Ringkasan

- Integrasi PJAP, bank H2H, dan SATUSEHAT FHIR R4 harus berada di balik anti-corruption layer dan terpisah dari transaksi database inti via outbox asinkron.
- Validasi NPWP 16 digit, NITKU 22 digit, dan kode transaksi DJP (`01`–`09`) sejak awal; kode `04` khusus DPP Nilai Lain (`11/12 × 12%` pada PMK 131/2024), bukan default semua invoice PKP.
- Faktur `Rejected` dikirim ulang dengan `SubmissionId` baru; faktur `Approved` dikoreksi lewat mekanisme penggantian.
- Pada FHIR R4 (SATUSEHAT), pakai OAuth 2.0 `client_credentials`, simpan NIK di `Patient.identifier`, dan rujuk `Encounter.subject.reference` ke logical `Patient/{id}` — bukan NIK di URL.
- Ganti SHA-256 polos dengan HMAC-SHA256 (atau signature asimetris) atas string kanonik `InvariantCulture` dan bandingkan memakai `CryptographicOperations.FixedTimeEquals`.
- Idempotency fingerprint membalas `200 OK` (`replayed: true`) untuk payload identik dan `409 Conflict` (Problem Details RFC 9457) untuk payload berbeda pada `BatchId` sama.
- `kode/ErpIndo.slnx` adalah simulasi in-memory (`simulationMode = true`); di production gunakan konfigurasi regulasi bertanggal efektif, Key Vault/Secret Manager, serta resilience HTTP dengan retry eksponensial dan circuit breaker.

## Referensi resmi

- [DJP — Kode Transaksi Faktur Pajak](https://www.pajak.go.id/id/artikel/kode-transaksi-faktur-pajak)
- [DJP — PMK 131/2024: Tarif PPN Sebelas per Dua Belas](https://www.pajak.go.id/id/artikel/pmk-1312024-tarif-ppn-sebelas-dua-belas)
- [HL7 FHIR R4 — References](https://www.hl7.org/fhir/R4/references.html)
- [SATUSEHAT Kemenkes — Dokumentasi Platform](https://satusehat.kemkes.go.id/platform/docs/id/)
- [RFC 2104 — HMAC: Keyed-Hashing for Message Authentication](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 9457 — Problem Details for HTTP APIs](https://datatracker.ietf.org/doc/html/rfc9457)
- [Microsoft Learn — CryptographicOperations.FixedTimeEquals Method](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals)
- [Microsoft Learn — Build Resilient HTTP Apps (.NET)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Microsoft Learn — Safe Storage of App Secrets in Development (ASP.NET Core)](https://learn.microsoft.com/en-us/aspnet/core/security/app-secrets)

## Checkpoint capstone

Terapkan pola dari modul ini ke [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada milestone **M5** (`M5-F01`, `M5-F02`, serta aturan `BR-24`, `BR-25`, `BR-26`, dan `BR-29`):

- [ ] Faktur pajak dari invoice PKP (`BR-24`, `BR-25`) dikirim secara asinkron lewat outbox ke PJAP simulator dengan validasi NPWP 16 digit, NITKU 22 digit, dan kode transaksi DJP (`04` untuk DPP Nilai Lain `11/12 × 12%` pada penjualan furnitur non-mewah).
- [ ] Simulator PJAP yang lambat atau mati tidak menghambat posting invoice penjualan; worker menerapkan retry eksponensial dan mencatat kegagalan permanen untuk tinjauan staf pajak.
- [ ] Faktur pajak yang ditolak karena NITKU tidak valid berubah menjadi status `Rejected` beserta alasannya dan dapat diperbaiki lalu dikirim ulang memakai `SubmissionId` baru (`M5-F01`).
- [ ] Rekonsiliasi harian (`BR-26`) memastikan nilai DPP dan PPN konsisten antara invoice penjualan, jurnal PPN Keluaran, dan faktur pajak yang sudah `Approved`.
- [ ] (Opsional) Batch pembayaran utang supplier ke simulator bank host-to-host (`M5-F02`) memakai kanonisasi deterministik, HMAC-SHA256 ber-`FixedTimeEquals` dengan secret dari konfigurasi aman, serta menegakkan replay `200 OK` dan konflik payload `409 Conflict` per `BatchId`.

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
