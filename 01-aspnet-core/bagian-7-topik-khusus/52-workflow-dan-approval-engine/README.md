# Modul 52 — Workflow & Approval Engine di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 51 · Aspire lanjutan & cloud-native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md), dasar EF Core lanjutan ([Modul 50](../50-ef-core-lanjutan/README.md)), dan otorisasi berbasis policy/resource (Bagian II)

Pada ERP manufaktur **PT Jati Rekaan Furnitama**, setiap Purchase Request (PR) bahan baku seperti papan jati, hardware, dan bahan finishing tidak langsung berubah menjadi Purchase Order (PO). Dokumen harus melewati alur persetujuan bertingkat sesuai nominal, aturan pemisahan tugas, delegasi saat approver cuti, serta eskalasi otomatis bila melewati batas waktu layanan (SLA). Menanam aturan itu sebagai `if`/`else` di controller membuat setiap perubahan kebijakan memaksa rilis ulang kode dan berisiko merusak PR yang sedang berjalan.

Modul ini memandu Anda membangun fondasi workflow dan approval engine di ASP.NET Core 10. Kita membedah state machine yang menjaga [invariant](../../../05-lampiran/glosarium.md#invariant) transisi status, matriks approval data-driven beserta snapshot versinya, anti self-approval dan delegasi di [audit trail](../../../05-lampiran/glosarium.md#audit-trail), eskalasi berbasis hari kerja dengan notifikasi [idempotent](../../../05-lampiran/glosarium.md#idempotency), serta trade-off [concurrency](../../../05-lampiran/glosarium.md#concurrency) dan persistensi. Seluruh contoh merujuk pada prototype offline di [kode/ErpWorkflow.slnx](kode/ErpWorkflow.slnx) dan latihan di [solusi/](solusi/).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Merancang state machine dokumen ERP yang menolak lompatan status ilegal seperti `Draft` menuju `Approved`.
2. Membangun resolver matriks approval data-driven dengan snapshot versi aturan saat dokumen di-submit.
3. Menerapkan Segregation of Duties (SoD) dan anti self-approval (langsung maupun via delegasi) dengan audit `ActorId`, `OnBehalfOfId`, waktu [UTC](../../../05-lampiran/glosarium.md#utc), dan transisi status.
4. Merancang eskalasi otomatis untuk dokumen tertunda lebih dari 2 hari kerja beserta notifikasi at-least-once yang idempotent.
5. Menganalisis keterbatasan prototype in-memory dan jalur peningkatan ke EF Core optimistic concurrency, `BackgroundService` dengan `TimeProvider`, serta Transactional Outbox.
6. Menguji alur approval, delegasi, anti self-approval, dan eskalasi melalui [integration test](../../../05-lampiran/glosarium.md#integration-test) `WebApplicationFactory<Program>`.

## Konsep

### Masalah yang diselesaikan

Pada ERP manufaktur, dokumen inti punya siklus hidup panjang. PR senilai Rp45.000.000 di PT Jati Rekaan Furnitama dapat diajukan Senin pagi, didelegasikan Rabu pagi saat manajer dinas ke Jepara, atau macet melewati jadwal produksi. Ada lima masalah teknis yang diselesaikan modul ini:

1. **Transisi status yang mudah ditembus.** Endpoint yang menerima `status` mentah dari client membiarkan bug frontend atau request nakal melompati approval atau membuka kembali `Rejected`.
2. **Aturan nominal yang sering berubah.** Batas wewenang kepala cabang, manajer purchasing, dan direktur keuangan berubah mengikuti inflasi atau kebijakan audit. Hardcode batas nominal memaksa deployment aplikasi dan menghapus jejak aturan lama.
3. **Delegasi dan risiko fraud.** Operasional tidak boleh berhenti saat approver cuti, tetapi delegasi longgar membuka celah **self-approval via proxy** untuk menyetujui PR buatan sendiri.
4. **Dokumen menggantung.** Tanpa [scheduler](../../../05-lampiran/glosarium.md#scheduler) berbasis hari kerja, PR mendesak berhenti di inbox approver dan menghambat produksi.
5. **Kondisi balap dan notifikasi ganda.** Dua request approve bersamaan bisa menaikkan level dua kali, sementara retry email atau broker bisa membanjiri direktur dengan notifikasi duplikat.

Empat masalah pertama disimulasikan offline di `kode/src/Belajar.WorkflowApi/Program.cs`; aspek persistensi, concurrency token, `BackgroundService`, dan Outbox dibahas sebagai jalur menuju production dan milestone M5 capstone.

### State machine dokumen ERP dan transisi yang dikunci

State machine membatasi dokumen agar hanya berada di satu status valid dan hanya berpindah sesuai pasangan `(status asal, tujuan)` yang diizinkan. Domain layer mengganti setter bebas `doc.Status = req.NewStatus` dengan guard eksplisit.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted: Submit (evaluasi matriks)
    Submitted --> Level1Approved: Approve Level 1 / Delegasi
    Submitted --> Approved: Approve Final (jika hanya 1 level)
    Submitted --> Rejected: Reject
    Submitted --> Escalated: Pending lebih dari 2 hari kerja
    Level1Approved --> Approved: Approve Final
    Level1Approved --> Rejected: Reject
    Level1Approved --> Escalated: Pending lebih dari 2 hari kerja
    Escalated --> Level1Approved: Approve Level 1 oleh atasan
    Escalated --> Approved: Approve Final oleh atasan
    Escalated --> Rejected: Reject oleh atasan
    Approved --> [*]
    Rejected --> [*]
```

Dua nuansa arsitektural penting pada diagram di atas:

1. **Terminal state bersifat final.** `Approved` dan `Rejected` tidak punya transisi keluar. Jika PR yang sudah disetujui berubah material—sesuai `BR-06` capstone, total naik lebih dari 10% atau melewati batas level—status kembali eksplisit ke `PendingApproval` dan seluruh approval diulang. Penurunan nilai tidak memicu approval ulang.
2. **Eskalasi tidak memutus jalur keputusan.** Prototype Modul 52 menimpa `Status` menjadi `"Escalated"`, dan `Approve` tetap mengizinkannya selama bukan `"Approved"` atau `"Rejected"`. Di production, lebih bersih memisahkan status bisnis (`PendingApproval`, `Approved`, `Rejected`) dari metadata SLA (`EscalationLevel`, `EscalatedAtUtc`, `CurrentAssigneeRole`) agar filter dashboard tetap jelas.

Contoh guard paling ringkas memakai switch expression tuple ada di `solusi/latihan-2/DocumentStateMachineGuard.cs`:

```csharp
// File: solusi/latihan-2/DocumentStateMachineGuard.cs
static bool CanTransition(string from, string to) => (from, to) switch
{
    ("Draft", "Submitted") => true,
    ("Submitted", "Level1Approved") or ("Submitted", "Approved") or ("Submitted", "Rejected") => true,
    ("Level1Approved", "Approved") or ("Level1Approved", "Rejected") => true,
    _ => false,
};
```

Pola ini fail-closed: pasangan di luar daftar langsung jatuh ke `_ => false`. Di production, ganti `string` dengan `enum` (`PurchaseRequestStatus`) agar salah ketik tertangkap compiler.

### Matriks approval data-driven dan snapshot versi aturan

Kebijakan nominal adalah data operasional, bukan logika statis. Ketika batas satu level naik dari Rp10.000.000 menjadi Rp15.000.000, `SystemAdmin` cukup menerbitkan versi matriks baru tanpa menunggu deployment. Prototype memakai `decimal` agar perhitungan rupiah presisi:

| Rentang total PR (IDR) | Level approver di prototype (`kode/`) | Referensi aturan `BR-05` di Capstone |
|---|---|---|
| ≤ Rp10.000.000 | `PurchasingManager` (1 level) | `Supervisor Purchasing` (1 level) |
| > Rp10.000.000 | `PurchasingManager`, lalu `FinanceDirector` (2 level) | Lihat catatan penyesuaian batas level di bawah |

> [!NOTE]
> Prototype di `kode/` Modul 52 menyederhanakan matriks menjadi ambang tunggal Rp10.000.000 (`PurchasingManager` lalu `FinanceDirector`) agar fokus tetap pada mekanisme engine. Pada dokumen Capstone Mini ERP Manufaktur (`BR-05`), matriks bersifat kumulatif dan memakai penamaan role `Supervisor Purchasing` serta `Manajer Purchasing` / `Direktur` sesuai atribut `approval_level` di Keycloak (`Supervisor`, `Manager`). Prinsip engine-nya identik: batas nominal dan daftar role selalu dibaca dari aturan yang aktif, bukan diasumsikan tetap oleh caller.

Dalam `kode/src/Belajar.WorkflowApi/Program.cs`, fungsi `Submit` mengilustrasikan ide penting meskipun masih memakai aturan in-memory: **begitu PR di-submit, daftar level yang wajib dilalui langsung disalin ke objek dokumen (`RequiredLevels`)**.

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
    public WorkflowDoc Submit(SubmitPrRequest req)
    {
        var levels = req.AmountIdr > 10_000_000m
            ? new List<string> { "PurchasingManager", "FinanceDirector" }
            : new List<string> { "PurchasingManager" };

        var doc = new WorkflowDoc
        {
            DocId = req.DocId,
            RequesterId = req.RequesterId,
            AmountIdr = req.AmountIdr,
            RequiredLevels = levels,
        };
        _docs[req.DocId] = doc;
        AuditTrail.Enqueue($"SUBMIT:{req.DocId}:By={req.RequesterId}");
        return doc;
    }
```

Begitu PR di-submit, `RequiredLevels` langsung disalin ke objek dokumen. Mekanisme ini disebut **snapshot versi matriks** ([snapshot](../../../05-lampiran/glosarium.md#snapshot)). Jika PR Rp12.000.000 di-submit Senin saat ambang dua level adalah Rp10.000.000, lalu Selasa `SystemAdmin` menaikkan ambang menjadi Rp20.000.000, engine yang membaca ulang matriks aktif akan salah menganggap approval level 1 sudah cukup atau mengacaukan `CurrentLevelIndex`.

Di database production, pisahkan skema ke tiga tabel:

1. `ApprovalMatrixVersions`: versi aturan immutable (`Id`, `CompanyId`, `DocumentType`, `VersionNumber`, `EffectiveFromUtc`, `PublishedBy`, `Status`). Perubahan selalu membuat baris versi baru.
2. `ApprovalMatrixRules`: rentang nominal dan urutan (`MatrixVersionId`, `MinAmountIdr`, `MaxAmountIdr`, `SequenceOrder`, `RequiredRole`, `SlaBusinessDays`). Validasi overlap dan gap sebelum versi di-publish.
3. `DocumentApprovalSteps`: snapshot eksekusi per dokumen (`DocumentId`, `MatrixVersionId`, `SequenceOrder`, `RequiredRole`, `Status`, `DecidedByActorId`, `OnBehalfOfId`, `DecidedAtUtc`, `Comment`) yang di-insert bersama `Submit` dalam satu transaksi.

### Pemisahan tugas (SoD), delegasi sementara, dan audit trail

Approval engine bukan sekadar fitur kenyamanan alur kerja; ia adalah kontrol internal keuangan. Prinsip dasarnya adalah **Segregation of Duties (SoD)** atau pemisahan tugas: tidak boleh ada satu orang yang memegang kendali penuh atas siklus pengeluaran dana dari awal hingga akhir (membuat permintaan, menyetujui, dan mengeluarkan PO).

```mermaid
sequenceDiagram
    participant D as Deputi (ActorId)
    participant API as Workflow API
    participant E as Approval Engine
    participant A as Audit Trail

    D->>API: POST /api/workflow/pr/PR-52-1/approve (OnBehalfOfId=mgr-purchasing)
    API->>E: Approve(docId, req)
    E->>E: Cek status bukan Approved/Rejected
    E->>E: Cek ActorId bukan RequesterId (Anti self-approval)
    E->>E: Cek delegasi aktif & tidak melanggar SoD
    E->>E: Naikkan CurrentLevelIndex & hitung status baru
    E->>A: Catat APPROVE + ActorId + OnBehalfOfId + UTC + Status
    E-->>API: 200 OK (WorkflowDoc)
    API-->>D: JSON status Level1Approved
```

Tiga lapisan kontrol yang wajib berjalan bersamaan:

1. **Anti self-approval langsung.** Jika `RequesterId == ActorId`, tolak aksi tersebut. Prototype mengembalikan `400 Bad Request`; capstone `MiniErp` (`BR-07`) mengembalikan `403 Forbidden` dengan [ProblemDetails](../../../05-lampiran/glosarium.md#problem-details) `approval/self-approval-not-allowed`.
2. **Anti double approval dan self-approval via proxy.** Satu orang dilarang menyetujui dua level berbeda pada PR yang sama (`BR-07`). Saat delegasi aktif, engine wajib memeriksa `ActorId` (pelaku nyata) maupun `OnBehalfOfId` (delegator) terhadap `RequesterId` agar pembuat PR tidak bisa menyetujui dokumennya sendiri lewat perantara.
3. **Delegasi berbatas waktu.** Di production, `OnBehalfOfId` divalidasi ke tabel `ApprovalDelegations` (`DelegatorId`, `DelegateeId`, `RoleScope`, `ValidFromUtc`, `ValidToUtc`, `IsRevoked`) agar wewenang otomatis gugur setelah periode cuti berakhir.

Setiap keputusan wajib ditulis ke [audit trail](../../../05-lampiran/glosarium.md#audit-trail) append-only dengan kolom `ActorId`, `OnBehalfOfId`, `OccurredAtUtc` ([UTC](../../../05-lampiran/glosarium.md#utc)), transisi `FromStatus` → `ToStatus`, `StepSequence`, `MatrixVersionId`, [correlation ID](../../../05-lampiran/glosarium.md#correlation-id), serta alasan wajib saat `Reject`. Prototype memakai `ConcurrentQueue<string>` yang hilang saat restart; di production, gunakan tabel khusus dengan hak akses akun aplikasi terbatas `INSERT` dan `SELECT` saja.

### Eskalasi otomatis berbasis hari kerja dan notifikasi idempotent

Approval yang tidak dijawab memperlambat rantai pasok. Aturan `BR-08` di PT Jati Rekaan Furnitama menetapkan bahwa approval yang tertunda **lebih dari 2 hari kerja** harus dieskalasi ke atasan approver dan memicu notifikasi.

```mermaid
flowchart LR
    T["PeriodicTimer (tiap 15 menit)"] --> W["BackgroundService (Scope baru)"]
    W --> Q["Query langkah PendingApproval yang belum dieskalasi"]
    Q --> C["Hitung hari kerja (TimeProvider + Kalender Libur WIB)"]
    C -->|"Selisih <= 2 hari kerja"| SKIP["Lewati"]
    C -->|"Selisih > 2 hari kerja"| TX["Transaksi DB: Update EscalationLevel + Insert Audit + Insert Outbox"]
    TX --> P["Outbox Relay Worker"]
    P --> N["Kirim Email / Chat (Idempotency-Key)"]
```

Tiga detail penting agar eskalasi andal di production:

1. **Hari kerja Indonesia bukan selisih kalender mentah.** PR yang di-submit Jumat sore pukul 16.00 WIB sudah melewati 65 jam kalender pada Senin pukul 09.00 WIB, padahal baru beberapa jam kerja. Pakai `IBusinessDayCalculator` yang menyimpan timestamp dalam [UTC](../../../05-lampiran/glosarium.md#utc), mengonversi ke zona waktu pabrik (`Asia/Jakarta`/`Asia/Makassar`/`Asia/Jayapura`), membaca kalender libur nasional dari database, dan menyuntikkan `TimeProvider` agar test deterministik.
2. **Eksekusi periodik dengan `BackgroundService` dan `PeriodicTimer`.** Prototype memakai endpoint manual `POST /api/workflow/escalate` untuk kemudahan test. Di production, [worker](../../../05-lampiran/glosarium.md#worker) membuat scope DI baru (`IServiceScopeFactory.CreateAsyncScope()`) tiap iterasi dan memakai lock database atau distributed lock saat di-deploy multi-replika.
3. **Notifikasi Outbox yang [at-least-once](../../../05-lampiran/glosarium.md#at-least-once) dan [idempotent](../../../05-lampiran/glosarium.md#idempotency).** Mengirim email langsung di dalam transaksi approval berisiko gagal commit atau mengirim notifikasi palsu. Tulis baris `OutboxMessages` berisi `IdempotencyKey` (misalnya `escalate:{docId}:step:{stepId}:level:{escalationLevel}`) di transaksi yang sama dengan update status dan audit. Relay worker mengirimkannya ke broker/email, sementara consumer memeriksa unique index `IdempotencyKey` agar direktur tidak menerima email duplikat.

### Concurrency, persistence, dan kapan memakai engine orkestrasi eksternal

Meskipun `_docs` di `kode/src/Belajar.WorkflowApi/Program.cs` bertipe `ConcurrentDictionary<string, WorkflowDoc>`, mutasi dua baris berurutan di properti objek tidak atomic:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
        doc.CurrentLevelIndex++;
        doc.Status = doc.CurrentLevelIndex >= doc.RequiredLevels.Count ? "Approved" : "Level1Approved";
```

Dua [thread](../../../05-lampiran/glosarium.md#race-condition) dapat sama-sama melewati pengecekan terminal state lalu menaikkan `CurrentLevelIndex` dua kali hingga dokumen melompat ke `"Approved"`. Selain itu, `AuditTrail.Enqueue(...)` berada di luar transaksi bersama perubahan `doc.Status`.

Di EF Core ([Modul 50](../50-ef-core-lanjutan/README.md)), tutup [race condition](../../../05-lampiran/glosarium.md#race-condition) tersebut dengan:

- **Optimistic concurrency token** (`rowversion` di SQL Server atau kolom versi di PostgreSQL). Saat konflik terjadi, EF Core melempar `DbUpdateConcurrencyException` yang diterjemahkan endpoint ke `409 Conflict`.
- **Conditional update (`ExecuteUpdateAsync`)** dengan predikat `WHERE Id = @id AND Status = 'Submitted'` agar tepat satu pemanggil yang memenangkan transisi.

Pada titik ini muncul pertanyaan arsitektural klasik: **kapan kita cukup membangun state machine sendiri di ASP.NET Core + database, kapan memakai library state machine, dan kapan beralih ke durable workflow engine eksternal?**

| Pendekatan | Kelebihan | Kekurangan / trade-off | Kapan tepat dipakai |
|---|---|---|---|
| **Custom state machine (C# + EF Core)** | Zero dependency lisensi eksternal, skema database transparan bagi SQL reporting/BI, mudah diuji dan di-debug | Fitur lanjutan (parallel fork/join, visual designer, compensations lintas 5 service) harus dirancang sendiri | Approval PR/PO/cuti/invoice standar di satu bounded context seperti `MiniErp` |
| **Library in-process (mis. Stateless)** | Guard, trigger, entry/exit hook, dan ekspor grafik DOT rapi di dalam kode C# | Tetap butuh penyimpanan status, lock/concurrency, dan scheduler eksternal yang Anda bangun sendiri | Domain memiliki banyak status & sub-status kompleks dalam satu service, tetapi tidak butuh orkestrasi terdistribusi |
| **Durable workflow engine (mis. Temporal, Elsa, Azure Durable Functions)** | Timer berbulan-bulan, retry terkelola, replay deterministik, kompensasi saga, dan histori visual bawaan | Menambah beban operasional (cluster/worker/schema terpisah), kurva belajar aturan determinisme, atau evaluasi lisensi | Proses bisnis berumur sangat panjang (minggu/bulan), melibatkan banyak microservice, integrasi API eksternal yang sering gagal, atau butuh visual designer bagi tim non-teknis |

> [!TIP]
> Selalu mulai dari pendekatan paling sederhana yang memenuhi kebutuhan bisnis. Pada ERP manufaktur internal seperti PT Jati Rekaan Furnitama, 90% kebutuhan approval PR/PO/invoice tuntas dengan bersih menggunakan custom state machine berbasis EF Core + `ApprovalMatrixRules` + `BackgroundService` + Outbox. Baru pertimbangkan durable workflow engine ketika alur mulai melintasi banyak service eksternal atau membutuhkan timer serta kompensasi saga yang kompleks.

## Praktik

Pada bagian ini kita menelusuri secara langsung implementasi offline prototype yang ada di `kode/ErpWorkflow.slnx`. Perlu dicatat dengan jelas: proyek ini berjalan **100% offline di memori** (memakai `ConcurrentDictionary` dan `ConcurrentQueue`, tanpa SQL Server/PostgreSQL, tanpa SMTP server, tanpa message broker, dan tanpa autentikasi JWT live) agar Anda dapat mempelajari inti state machine, resolusi matriks, anti self-approval, delegasi, dan eskalasi secara cepat. Di bagian [Konvensi & best practice production](#konvensi--best-practice-production), kita akan memetakan setiap penyederhanaan ini ke bentuk production-nya.

### Langkah 1 · Memeriksa struktur solution dan prasyarat

Pastikan SDK .NET 10 terpasang di mesin Anda. Struktur proyek di dalam folder modul ini adalah sebagai berikut:

```text
52-workflow-dan-approval-engine/
├── kode/
│   ├── ErpWorkflow.slnx
│   ├── uji.ps1
│   ├── src/Belajar.WorkflowApi/
│   │   ├── Belajar.WorkflowApi.csproj
│   │   └── Program.cs
│   └── tests/Belajar.WorkflowApi.Tests/
│       ├── Belajar.WorkflowApi.Tests.csproj
│       └── WorkflowIntegrationTests.cs
└── solusi/
    ├── latihan-1/ApprovalMatrixResolver.cs
    ├── latihan-2/DocumentStateMachineGuard.cs
    ├── latihan-3/ApprovalDelegationAudit.cs
    └── latihan-4/ApprovalEscalationScheduler.cs
```

Lihat file konfigurasi proyek utama di bawah ini. Perhatikan bahwa `<TargetFramework>net10.0</TargetFramework>`, `<Nullable>enable</Nullable>`, dan `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` diaktifkan sehingga setiap warning nullability atau konversi langsung menghentikan build:

```xml
<!-- File: kode/src/Belajar.WorkflowApi/Belajar.WorkflowApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Sementara proyek test `Belajar.WorkflowApi.Tests.csproj` mem-pin versi dependency secara eksplisit untuk integration testing (`Microsoft.AspNetCore.Mvc.Testing` `10.0.15`, `Microsoft.NET.Test.Sdk` `18.12.1`, `xunit` `2.9.3`, `xunit.runner.visualstudio` `3.1.5`).

### Langkah 2 · Membedah model request, dokumen, dan penyimpanan in-memory

Buka `kode/src/Belajar.WorkflowApi/Program.cs`. Pada bagian awal, API didaftarkan menggunakan Minimal API ASP.NET Core 10 dengan `ApprovalWorkflowEngine` sebagai singleton:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ApprovalWorkflowEngine>();

var app = builder.Build();

app.MapPost("/api/workflow/pr/submit", (SubmitPrRequest req, ApprovalWorkflowEngine engine) =>
    Results.Ok(engine.Submit(req)));

app.MapPost("/api/workflow/pr/{id}/approve", (string id, ApprovePrRequest req, ApprovalWorkflowEngine engine) =>
    engine.Approve(id, req));

app.MapPost("/api/workflow/escalate", (int pendingBusinessDays, ApprovalWorkflowEngine engine) =>
    Results.Ok(engine.EscalateOverdue(pendingBusinessDays)));

app.Run();

public partial class Program;
```

Baris `public partial class Program;` sangat penting karena memberi visibilitas kepada `WebApplicationFactory<Program>` pada proyek integration test. Di bawahnya terdapat [record](../../../05-lampiran/glosarium.md#record) [DTO](../../../05-lampiran/glosarium.md#dto) input dan class entity dokumen:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
public sealed record SubmitPrRequest(string DocId, string RequesterId, decimal AmountIdr);

public sealed record ApprovePrRequest(string ActorId, string? OnBehalfOfId);

public sealed class WorkflowDoc
{
    public required string DocId { get; init; }
    public required string RequesterId { get; init; }
    public required decimal AmountIdr { get; init; }
    public required List<string> RequiredLevels { get; init; }
    public int CurrentLevelIndex { get; set; }
    public string Status { get; set; } = "Submitted";
}
```

Perhatikan penggunaan `decimal AmountIdr` agar nominal rupiah presisi tanpa galat floating-point, dan `required`/`init` untuk mencegah mutasi tidak sengaja pada `DocId`, `RequesterId`, serta `AmountIdr` setelah dokumen diajukan. Penyimpanan state dan audit sementara berada di dalam `ApprovalWorkflowEngine`:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
public sealed class ApprovalWorkflowEngine
{
    private readonly ConcurrentDictionary<string, WorkflowDoc> _docs = new();
    public ConcurrentQueue<string> AuditTrail { get; } = new();
```

### Langkah 3 · Menelusuri resolusi matriks dan submit dokumen

Pada method `Submit`, nominal PR menentukan daftar `RequiredLevels` yang langsung di-snapshot ke instance `WorkflowDoc`:

- Nominal `<= 10_000_000m` membutuhkan 1 level (`PurchasingManager`).
- Nominal `> 10_000_000m` membutuhkan 2 level berurutan (`PurchasingManager`, lalu `FinanceDirector`).

Setelah disimpan ke `_docs`, engine langsung menuliskan entri audit awal `SUBMIT:{req.DocId}:By={req.RequesterId}`. Pada kode production, langkah ini akan menyertakan validasi `AmountIdr > 0`, pemeriksaan apakah `DocId` belum pernah di-submit (menghindari penimpaan diam-diam oleh `_docs[req.DocId] = doc`), dan penyimpanan status bersama daftar langkah `DocumentApprovalSteps` di dalam satu transaksi database.

### Langkah 4 · Menelusuri approval bertingkat, anti self-approval, dan audit delegasi

Sekarang perhatikan method `Approve` di `kode/src/Belajar.WorkflowApi/Program.cs`:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
    public IResult Approve(string docId, ApprovePrRequest req)
    {
        if (!_docs.TryGetValue(docId, out var doc)) return Results.NotFound();
        if (doc.RequesterId == req.ActorId)
        {
            return Results.BadRequest(new { error = "Self-approval dilarang" });
        }
        if (doc.Status is "Approved" or "Rejected")
        {
            return Results.Conflict(new { error = "Dokumen sudah selesai" });
        }

        doc.CurrentLevelIndex++;
        doc.Status = doc.CurrentLevelIndex >= doc.RequiredLevels.Count ? "Approved" : "Level1Approved";
        var delegationNote = string.IsNullOrWhiteSpace(req.OnBehalfOfId) ? "" : $":DelegatedFrom={req.OnBehalfOfId}";
        AuditTrail.Enqueue($"APPROVE:{docId}:Actor={req.ActorId}{delegationNote}:Status={doc.Status}");
        return Results.Ok(doc);
    }
```

Tiga guard berjalan secara berurutan: keberadaan dokumen (`404 NotFound`), larangan self-approval (`400 BadRequest` pada prototype; di capstone `BR-07` memakai `403 Forbidden` ProblemDetails), dan penguncian terminal state (`409 Conflict` bila status sudah `Approved` atau `Rejected`). Barulah `CurrentLevelIndex` dinaikkan: jika sudah mencapai jumlah `RequiredLevels`, status menjadi `Approved`; jika belum, status menjadi `Level1Approved`. Bila `OnBehalfOfId` terisi, catatan `:DelegatedFrom={req.OnBehalfOfId}` disematkan bersama `Actor={req.ActorId}` di `AuditTrail`.

### Langkah 5 · Menelusuri eskalasi dokumen tertunda

Method `EscalateOverdue` memeriksa apakah `pendingBusinessDays > 2`, lalu menyapu seluruh dokumen yang masih berstatus `Submitted` atau `Level1Approved`:

```csharp
// File: kode/src/Belajar.WorkflowApi/Program.cs
    public object EscalateOverdue(int pendingBusinessDays)
    {
        var escalated = new List<string>();
        if (pendingBusinessDays > 2)
        {
            foreach (var doc in _docs.Values.Where(d => d.Status is "Submitted" or "Level1Approved"))
            {
                doc.Status = "Escalated";
                escalated.Add(doc.DocId);
                AuditTrail.Enqueue($"ESCALATE:{doc.DocId}:Days={pendingBusinessDays}");
            }
        }
        return new { escalatedCount = escalated.Count, escalated };
    }
```

Perhatikan batas tegasnya: `pendingBusinessDays > 2` berarti tepat 2 hari kerja **belum** memicu eskalasi; baru pada hari kerja ke-3 (atau lebih) dokumen dieskalasi. Mengubah `doc.Status` menjadi `"Escalated"` juga memastikan pemanggilan ulang `EscalateOverdue` tidak memasukkan dokumen yang sama kedua kalinya ke `escalated` maupun `AuditTrail`—contoh sederhana sifat idempotent pada perubahan status eskalasi.

### Langkah 6 · Membedah integration test dengan WebApplicationFactory

Integration test di `kode/tests/Belajar.WorkflowApi.Tests/WorkflowIntegrationTests.cs` menjalankan seluruh pipeline HTTP ASP.NET Core di dalam memori memakai `WebApplicationFactory<Program>`:

```csharp
// File: kode/tests/Belajar.WorkflowApi.Tests/WorkflowIntegrationTests.cs
    [Fact]
    public async Task MultiLevelApprovalDelegasiAuditDanEskalasiBerfungsi()
    {
        await _client.PostAsJsonAsync("/api/workflow/pr/submit", new
        {
            docId = "PR-52-1",
            requesterId = "staf-ppic",
            amountIdr = 25_000_000m,
        });

        var self = await _client.PostAsJsonAsync("/api/workflow/pr/PR-52-1/approve", new { actorId = "staf-ppic" });
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);

        var l1 = await _client.PostAsJsonAsync("/api/workflow/pr/PR-52-1/approve", new
        {
            actorId = "deputi-purchasing",
            onBehalfOfId = "mgr-purchasing",
        });
        var l1Json = await l1.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Level1Approved", l1Json.GetProperty("status").GetString());

        var esc = await _client.PostAsync("/api/workflow/escalate?pendingBusinessDays=3", null);
        var escJson = await esc.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, escJson.GetProperty("escalatedCount").GetInt32());

        var engine = _factory.Services.GetRequiredService<ApprovalWorkflowEngine>();
        Assert.Contains(engine.AuditTrail, a => a.Contains("DelegatedFrom=mgr-purchasing"));
    }
```

Test ini memverifikasi satu skenario ujung-ke-ujung yang utuh: submit PR senilai Rp25.000.000 (sehingga wajib 2 level), verifikasi bahwa pembuat PR (`staf-ppic`) ditolak saat mencoba approve sendiri, persetujuan level 1 oleh delegasi (`deputi-purchasing` atas nama `mgr-purchasing`) yang menggeser status ke `Level1Approved`, eskalasi saat tertunda 3 hari kerja, serta verifikasi entri delegasi tercatat di `AuditTrail`.

### Menjalankan dan menguji

Dari direktori `01-aspnet-core/bagian-7-topik-khusus/52-workflow-dan-approval-engine/`, jalankan skrip pengujian PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.WorkflowApi -> ...\kode\src\Belajar.WorkflowApi\bin\Release\net10.0\Belajar.WorkflowApi.dll
  Belajar.WorkflowApi.Tests -> ...\kode\tests\Belajar.WorkflowApi.Tests\bin\Release\net10.0\Belajar.WorkflowApi.Tests.dll
Test run for ...\kode\tests\Belajar.WorkflowApi.Tests\bin\Release\net10.0\Belajar.WorkflowApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 525 ms - Belajar.WorkflowApi.Tests.dll (net10.0)
LULUS ErpWorkflow.slnx
```

Untuk mencoba API secara manual dengan HTTP client (misalnya file `.http` di VS Code atau `Invoke-RestMethod`), jalankan aplikasi:

```powershell
dotnet run --project .\kode\src\Belajar.WorkflowApi\Belajar.WorkflowApi.csproj
```

Pada .NET 10, keempat solusi latihan berbentuk single-file app dapat dijalankan langsung tanpa file `.csproj`:

```powershell
dotnet run .\solusi\latihan-1\ApprovalMatrixResolver.cs
dotnet run .\solusi\latihan-2\DocumentStateMachineGuard.cs
dotnet run .\solusi\latihan-3\ApprovalDelegationAudit.cs
dotnet run .\solusi\latihan-4\ApprovalEscalationScheduler.cs
```

Hasil yang diharapkan:

```text
LULUS ApprovalMatrixResolver
LULUS DocumentStateMachineGuard
LULUS ApprovalDelegationAudit
LULUS ApprovalEscalationScheduler
```

## Konvensi & best practice production

Karena `kode/ErpWorkflow.slnx` sengaja dirancang ringan dan offline, tabel berikut merangkum perbedaan antara versi belajar dan arsitektur target production di `MiniErp`:

| Aspek | Prototype Modul 52 (`kode/`) | Target production (`MiniErp` / ERP nyata) |
|---|---|---|
| Penyimpanan state | `ConcurrentDictionary` di memori (hilang saat restart) | SQL Server / PostgreSQL via EF Core + optimistic concurrency (`rowversion` / kolom versi) |
| Matriks approval | Percabangan `if`/ternary di `Submit` | Tabel `ApprovalMatrixVersions` & `ApprovalMatrixRules` immutable + snapshot `DocumentApprovalSteps` |
| Identitas pemanggil | `actorId` & `onBehalfOfId` dikirim di JSON body | Diambil dari JWT `ClaimsPrincipal` terverifikasi; delegasi divalidasi ke tabel `ApprovalDelegations` aktif |
| Respons pelanggaran SoD | `400 Bad Request` dengan objek JSON anonim | `403 Forbidden` dengan [ProblemDetails](../../../05-lampiran/glosarium.md#problem-details) RFC 9457 (`approval/self-approval-not-allowed`) |
| Audit trail | `ConcurrentQueue<string>` teks bebas | Tabel append-only (`INSERT` & `SELECT` saja), timestamp UTC, `CorrelationId`, alasan wajib saat reject |
| Eskalasi SLA | Endpoint manual `POST /api/workflow/escalate` | `BackgroundService` + `PeriodicTimer` + `TimeProvider` + kalender hari kerja & libur nasional |
| Notifikasi | Tidak ada broker/SMTP live | Transactional Outbox + relay worker + `IdempotencyKey` agar email/chat tidak terkirim ganda |

> [!IMPORTANT]
> **Di production:** Simpan snapshot versi matriks approval yang berlaku saat PR di-submit agar perubahan aturan matriks di tengah jalan tidak membatalkan atau mengacaukan approval yang sedang berjalan.

Selain snapshot matriks, terapkan empat praktik berikut secara konsisten:

1. **Pisahkan status bisnis dari state penugasan & eskalasi.** Status dokumen PR sebaiknya tetap menggambarkan posisi bisnis (`Draft`, `PendingApproval`, `Approved`, `Rejected`, `Cancelled`), sementara urutan level (`CurrentStepOrder`), level eskalasi (`EscalationLevel`), dan deadline SLA disimpan di tabel `DocumentApprovalSteps`. Ini memudahkan laporan SLA tanpa merusak filter status PR di modul purchasing.
2. **Validasi `actorId` dan peran selalu di sisi server.** Mengambil identitas dari token JWT/OIDC (misalnya Keycloak pada `MiniErp`) dan memvalidasi claim `approval_level` atau role terhadap `RequiredRole` langkah aktif mencegah pemalsuan identitas maupun penyalahgunaan Broken Object Level Authorization ([OWASP API1:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)).
3. **Jaga konsistensi transaksi tunggal untuk state + step + audit + outbox.** Setiap perintah `Submit`, `Approve`, `Reject`, dan `Escalate` harus mengubah header dokumen, langkah approval, menambahkan baris audit, dan menyisipkan event notifikasi Outbox dalam satu `SaveChangesAsync()` atau transaksi database eksplisit. Jika satu langkah gagal, seluruh perubahan di-rollback bersama sehingga state dokumen tidak pernah berbeda dari audit trail-nya.
4. **Instrumentasi observability sejak awal.** Tambahkan structured logging dan metric OpenTelemetry seperti `workflow.approval.duration_hours`, `workflow.escalation.count`, serta `workflow.sod_violation.count`. Lonjakan pada `sod_violation` adalah sinyal dini percobaan penyalahgunaan akses, sedangkan kenaikan `approval.duration_hours` membantu manajemen menemukan bottleneck approver sebelum berdampak ke produksi.

> [!IMPORTANT]
> **Di production:** Jangan mengirim email atau memanggil webhook chat secara sinkron di dalam transaksi database approval. Gunakan pola Transactional Outbox dengan `IdempotencyKey` deterministik agar kegagalan sementara server email tidak membatalkan keputusan approval dan retry worker tidak membanjiri direktur dengan email ganda.

## Kesalahan umum (anti-pattern)

### 1. Membiarkan self-approval lolos lewat jalur delegasi (proxy)

Kesalahan yang sangat sering terjadi adalah memeriksa `RequesterId` hanya terhadap `OnBehalfOfId` atau melupakan pemeriksaan ketika flag delegasi aktif.

```csharp
// Salah: hanya memeriksa pemilik wewenang delegasi, bukan pelaku nyata
if (doc.RequesterId == (req.OnBehalfOfId ?? req.ActorId))
{
    return Results.Forbid();
}
```

Akibatnya: seorang staf yang membuat PR dapat memakai delegasi cuti atasannya untuk menyetujui PR miliknya sendiri. Sebaliknya, jika pengecekan hanya memeriksa `req.ActorId`, seorang manajer bisa membuat PR lalu meminta deputinya menyetujui PR tersebut atas nama si manajer.

```csharp
// Benar: tolak bila pelaku nyata, delegator, atau approver level lain adalah orang yang sama
var isSelfActor = string.Equals(doc.RequesterId, actorId, StringComparison.OrdinalIgnoreCase);
var isSelfDelegator = onBehalfOfId is not null
    && string.Equals(doc.RequesterId, onBehalfOfId, StringComparison.OrdinalIgnoreCase);
var alreadyApprovedOtherLevel = doc.Steps.Any(s =>
    s.Status == StepStatus.Approved &&
    (string.Equals(s.ActorId, actorId, StringComparison.OrdinalIgnoreCase)
     || (onBehalfOfId is not null && string.Equals(s.OnBehalfOfId, onBehalfOfId, StringComparison.OrdinalIgnoreCase))));

if (isSelfActor || isSelfDelegator || alreadyApprovedOtherLevel)
{
    return Results.Problem(
        type: "approval/self-approval-not-allowed",
        title: "Self-approval atau persetujuan ganda dilarang",
        statusCode: StatusCodes.Status403Forbidden);
}
```

> [!WARNING]
> **Jebakan:** Mengizinkan approver menyetujui dokumen lewat delegasi untuk PR yang ia buat sendiri (self-approval via proxy) membuka celah fraud pembelian.

### 2. Meng-hardcode batas nominal dan role approver di endpoint atau service

Banyak tim memulai dengan konstanta sederhana seperti `10_000_000m` langsung di dalam handler Minimal API karena terasa cepat saat MVP.

```csharp
// Salah: kebijakan berubah = ubah kode, build ulang, dan deploy ulang
app.MapPost("/api/pr/{id}/submit", (SubmitPrRequest req) =>
{
    var role = req.AmountIdr > 10_000_000m ? "FinanceDirector" : "PurchasingManager";
    // ...
});
```

Akibatnya: setiap penyesuaian batas nominal atau penambahan role (misalnya `PlantManager` khusus pabrik Jepara) menuntut siklus rilis software penuh. Lebih buruk lagi, aturan lama hilang dari histori sehingga tim audit tidak bisa membuktikan aturan mana yang berlaku saat sebuah PR tahun lalu disetujui.

```csharp
// Benar: baca versi matriks aktif dari repository dan simpan snapshot langkah ke dokumen
// Pseudo-code, tidak untuk dijalankan
var matrix = await matrixRepo.GetActiveVersionAsync("PR", doc.CompanyId, nowUtc, ct)
    ?? throw new InvalidOperationException("Matriks approval aktif tidak ditemukan.");

var matchedRules = matrix.Rules
    .Where(r => doc.TotalBeforeTaxIdr >= r.MinAmountIdr
             && (r.MaxAmountIdr is null || doc.TotalBeforeTaxIdr <= r.MaxAmountIdr))
    .OrderBy(r => r.SequenceOrder)
    .ToList();

doc.SnapshotApprovalSteps(matrix.VersionId, matchedRules, nowUtc);
```

### 3. Mengizinkan lompatan transisi status tanpa state machine guard

Endpoint pembaruan umum yang menyalin field `Status` langsung dari request DTO tampak praktis karena mengurangi jumlah endpoint.

```csharp
// Salah: client bebas mengirim status akhir tanpa melewati urutan approval
app.MapPatch("/api/pr/{id}", (Guid id, PatchPrRequest req, ErpDbContext db) =>
{
    var pr = db.PurchaseRequests.Find(id);
    if (pr is null) return Results.NotFound();
    pr.Status = req.Status; // Bisa melompat Draft -> Approved!
    db.SaveChanges();
    return Results.Ok(pr);
});
```

Akibatnya: celah otorisasi atau bug pada client dapat mengubah PR `Draft` langsung menjadi `Approved`, atau mengaktifkan kembali PR yang sudah `Rejected`. Tidak ada jejak siapa yang menyetujui di setiap level.

```csharp
// Benar: transisi hanya melalui method domain dan guard state machine eksplisit
// Pseudo-code, tidak untuk dijalankan
static bool CanTransition(PurchaseRequestStatus from, PurchaseRequestStatus to) => (from, to) switch
{
    (PurchaseRequestStatus.Draft, PurchaseRequestStatus.Submitted) => true,
    (PurchaseRequestStatus.Submitted, PurchaseRequestStatus.Level1Approved) => true,
    (PurchaseRequestStatus.Submitted, PurchaseRequestStatus.Approved) => true,
    (PurchaseRequestStatus.Submitted, PurchaseRequestStatus.Rejected) => true,
    (PurchaseRequestStatus.Level1Approved, PurchaseRequestStatus.Approved) => true,
    (PurchaseRequestStatus.Level1Approved, PurchaseRequestStatus.Rejected) => true,
    _ => false,
};
```

### 4. Memutasi status dokumen dan antrean audit tanpa perlindungan concurrency dan transaksi

Bahkan di dalam satu aplikasi yang memakai `ConcurrentDictionary`, mutasi dua langkah berurutan pada properti objek tidaklah atomic.

```csharp
// Salah: dua request approve bersamaan dapat melewati guard dan menaikkan index dua kali
if (doc.Status is "Approved" or "Rejected") return Results.Conflict();
doc.CurrentLevelIndex++;
doc.Status = doc.CurrentLevelIndex >= doc.RequiredLevels.Count ? "Approved" : "Level1Approved";
AuditTrail.Enqueue($"APPROVE:{doc.DocId}:{doc.Status}");
```

Akibatnya: pada kondisi balap (misalnya user double-click tombol Approve atau dua replika API berjalan berdampingan), satu klik ekstra dapat menyelesaikan level berikutnya tanpa pernah dilihat approver level tersebut. Jika persistensi audit gagal setelah status berubah, histori persetujuan hilang.

```csharp
// Benar: gunakan optimistic concurrency (RowVersion) + transaksi tunggal di EF Core
// Pseudo-code, tidak untuk dijalankan
try
{
    doc.ApproveStep(expectedStepOrder, actorId, onBehalfOfId, timeProvider.GetUtcNow());
    db.ApprovalAuditLogs.Add(auditEntry);
    db.OutboxMessages.Add(outboxEvent);
    await db.SaveChangesAsync(ct); // WHERE Id = @id AND RowVersion = @version
    return Results.Ok(doc.ToDto());
}
catch (DbUpdateConcurrencyException)
{
    return Results.Problem(
        type: "workflow/concurrency-conflict",
        title: "Dokumen baru saja diubah pengguna lain",
        statusCode: StatusCodes.Status409Conflict);
}
```

### 5. Menghitung eskalasi SLA dengan hari kalender mentah dan `DateTime.Now`

Mengukur keterlambatan approval memakai selisih waktu server lokal sangat rapuh terhadap akhir pekan, hari libur, dan perbedaan zona waktu container Linux (yang umumnya UTC) vs kantor operasional di Indonesia (WIB/WITA/WIT).

```csharp
// Salah: melanggar SLA hanya karena melewati Sabtu-Minggu, dan tidak deterministik saat diuji
var isOverdue = (DateTime.Now - step.AssignedAt).TotalDays > 2;
```

Akibatnya: setiap Senin pagi direktur dibanjiri email eskalasi palsu untuk PR yang baru dikirim Jumat sore. Selain itu, unit test tidak bisa memverifikasi batas tepat 2 vs 3 hari kerja tanpa memanipulasi tanggal sistem.

```csharp
// Benar: gunakan TimeProvider (UTC) dan kalkulator hari kerja berbasis zona waktu & kalender libur
// Pseudo-code, tidak untuk dijalankan
var nowUtc = timeProvider.GetUtcNow();
var elapsedBusinessDays = businessDayCalculator.CountBusinessDays(
    step.AssignedAtUtc,
    nowUtc,
    plantTimeZone, // contoh: Asia/Jakarta
    holidayCalendar);

if (elapsedBusinessDays > step.SlaBusinessDays)
{
    // Eskalasi dalam transaksi + Outbox notification dengan IdempotencyKey
}
```

> [!CAUTION]
> **Keamanan:** Jangan pernah mempercayai `actorId` atau `onBehalfOfId` mentah dari request body di lingkungan production. Selalu ikat `actorId` ke claim identitas terverifikasi pada JWT (`sub` / `oid`) dan verifikasi keabsahan `onBehalfOfId` ke tabel `ApprovalDelegations` aktif di server. Menerima identitas dari payload membuka celah pemalsuan persetujuan dan eskalasi privilege penuh.

## Di dunia nyata

Di **PT Jati Rekaan Furnitama**, workflow approval tidak berdiri sendiri melainkan berada di jalur kritis rantai pasok antara pabrik Jepara (pengolahan kayu) dan gudang Surabaya (distribusi). Ketika permintaan papan jati kelas A melonjak menjelang musim ekspor, staf PPIC bisa menerbitkan puluhan PR dalam sehari. Matriks approval yang bersifat data-driven memungkinkan manajemen keuangan melakukan penyesuaian sementara—misalnya menurunkan ambang persetujuan direktur untuk kategori bahan kimia finishing ketika harga naik tajam—tanpa mengganggu PR bahan baku kayu yang sedang menunggu tanda tangan.

Pada saat audit tahunan (misalnya ISO 9001 atau audit keuangan eksternal), pertanyaan auditor hampir selalu seragam: buktikan bahwa PO bernilai besar tidak pernah diterbitkan tanpa persetujuan berjenjang, buktikan tidak ada self-approval, dan jelaskan mengapa sebuah PR pada bulan lalu disetujui oleh staf yang bukan manajer definitif. Kombinasi snapshot `DocumentApprovalSteps`, validasi anti self-approval terhadap `ActorId` dan `OnBehalfOfId`, serta tabel audit append-only menjawab seluruh pertanyaan tersebut dalam hitungan detik tanpa perlu menelusuri ulang log teks aplikasi yang sudah berputar.

Dari sisi operasional kalender Indonesia, perhitungan hari kerja menjadi penentu kepercayaan pengguna terhadap notifikasi. Ketika pabrik tutup panjang saat libur Lebaran atau tahun baru, eskalasi otomatis yang tidak memperhitungkan daftar cuti bersama akan mengirim ratusan email peringatan kepada direksi yang sedang libur—dan begitu kembali bekerja, orang cenderung mematikan filter email notifikasi ERP karena dianggap spam. Memelihara kalender libur perusahaan sebagai data di database menjaga rasio sinyal-ke-derau (signal-to-noise ratio) notifikasi tetap tinggi.

Terakhir, perhatikan kebijakan lisensi saat memilih library pendukung di ekosistem .NET. Beberapa paket workflow, mediator, atau message bus populer memiliki perubahan lisensi komersial untuk perusahaan di atas ambang pendapatan tertentu (sebagaimana dicatat di panduan repository). Sebelum memasukkan library pihak ketiga seperti engine orkestrasi komersial, selalu periksa status lisensi terbarunya dan pastikan tim Anda benar-benar membutuhkan kompleksitas ekstra tersebut dibandingkan state machine C# biasa yang dibangun di atas EF Core.

## Latihan

Kerjakan keempat latihan mandiri berikut tanpa membuka folder `solusi/` terlebih dahulu. Masing-masing solusi berupa file C# tunggal (.NET 10) yang dapat dijalankan langsung dengan `dotnet run <NamaFile>.cs`.

1. **[Dasar] Latihan 1 — Approval Matrix Resolver**
   Buat fungsi `ResolveApprovers(decimal amountIdr)` yang mengembalikan daftar role approver berdasarkan nominal PR: nominal `<= 10_000_000m` mengembalikan 1 level (`PurchasingManager`), sedangkan nominal `> 10_000_000m` mengembalikan 2 level berurutan (`PurchasingManager`, lalu `FinanceDirector`). Tambahkan asersi pengujian untuk kedua cabang nominal. Sebagai pengembangan lanjutan, coba tambahkan tingkat ketiga untuk PR `> 50_000_000m` (bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md)).
   - *Kriteria selesai:* perintah `dotnet run .\ApprovalMatrixResolver.cs` mencetak `LULUS ApprovalMatrixResolver` tanpa exception, dan untuk nominal tepat `10_000_000m` mengembalikan tepat 1 level (bukan 2).

2. **[Dasar] Latihan 2 — Document State Machine Guard**
   Buat fungsi `CanTransition(string from, string to)` menggunakan switch expression tuple C# yang mengizinkan `Draft -> Submitted`, `Submitted -> Level1Approved | Approved | Rejected`, dan `Level1Approved -> Approved | Rejected`, serta menolak semua transisi lainnya termasuk `Draft -> Approved` dan keluar dari terminal state `Approved` atau `Rejected` (bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md)).
   - *Kriteria selesai:* perintah `dotnet run .\DocumentStateMachineGuard.cs` mencetak `LULUS DocumentStateMachineGuard`, mengembalikan `false` untuk `("Draft", "Approved")` serta `("Rejected", "Approved")`, dan `true` untuk `("Submitted", "Level1Approved")`.

3. **[Menengah] Latihan 3 — Approval Delegation Audit**
   Buat fungsi `RecordDelegatedApprove(string requester, string actor, string onBehalfOf)` yang menolak self-approval (melempar `InvalidOperationException` bila `requester == actor`) dan mengembalikan string audit terstruktur yang memuat `Actor=` serta `OnBehalfOf=`. Sebagai penguatan, tambahkan pemeriksaan anti self-approval untuk kasus `requester == onBehalfOf` (bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md)).
   - *Kriteria selesai:* perintah `dotnet run .\ApprovalDelegationAudit.cs` mencetak `LULUS ApprovalDelegationAudit`, log memuat `OnBehalfOf=mgr-1`, dan pemanggilan dengan `requester == actor` selalu melempar `InvalidOperationException`.

4. **[Tantangan] Latihan 4 — Approval Escalation Scheduler**
   Buat fungsi `ShouldEscalate(string status, int pendingBusinessDays)` yang hanya mengembalikan `true` jika status masih aktif menunggu (`Submitted` atau `Level1Approved`) dan `pendingBusinessDays > 2`. Sebagai tantangan tambahan, hubungkan logika ini dengan antrean notifikasi ber-`IdempotencyKey` serta hitung `pendingBusinessDays` menggunakan `TimeProvider` yang melompati Sabtu–Minggu (bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md)).
   - *Kriteria selesai:* perintah `dotnet run .\ApprovalEscalationScheduler.cs` mencetak `LULUS ApprovalEscalationScheduler`, mengembalikan `true` untuk `("Submitted", 3)`, serta mengembalikan `false` untuk `("Submitted", 2)` dan status terminal seperti `"Approved"`.

## Ringkasan

- State machine mengunci alur status dokumen secara eksplisit dan fail-closed agar transisi ilegal seperti `Draft -> Approved` maupun perubahan ulang terminal state (`Approved`/`Rejected`) ditolak di domain layer.
- Matriks approval berbasis data memisahkan perubahan kebijakan nominal dari siklus rilis kode, dan snapshot versi matriks saat `Submit` melindungi dokumen yang sedang berjalan dari perubahan aturan di tengah jalan.
- Pemisahan tugas (SoD) wajib memeriksa identitas pelaku nyata (`ActorId`), pemilik wewenang delegasi (`OnBehalfOfId`), serta histori persetujuan level sebelumnya agar celah self-approval via proxy dan persetujuan ganda tertutup rapat.
- Audit trail harus bersifat append-only dengan informasi lengkap (`ActorId`, `OnBehalfOfId`, waktu UTC, transisi status, `CorrelationId`, dan alasan penolakan).
- Eskalasi otomatis berbasis batas lebih dari 2 hari kerja memerlukan `TimeProvider`, zona waktu operasional Indonesia, dan kalender hari libur nasional, bukan selisih hari kalender mentah.
- Pengiriman notifikasi eskalasi maupun approval dijalankan melalui pola Transactional Outbox dengan `IdempotencyKey` deterministik agar aman menghadapi pengiriman ulang *at-least-once*.
- Prototype `kode/ErpWorkflow.slnx` berjalan offline di memori untuk mempermudah pembelajaran; di production, lindungi mutasi state dengan optimistic concurrency (`rowversion` / kolom versi) dan transaksi database tunggal di EF Core.

## Referensi resmi

- [Minimal APIs overview — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/overview) — Dasar routing, dependency injection, dan hasil respons Minimal API di ASP.NET Core.
- [Background tasks with hosted services in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/hosted-services) — Panduan resmi `BackgroundService` dan pengelolaan scoped dependency dengan `IServiceScopeFactory`.
- [PeriodicTimer Class — .NET API Reference](https://learn.microsoft.com/en-us/dotnet/api/system.threading.periodictimer) — API timer asynchronous non-overlapping untuk scheduler periodik di worker .NET.
- [TimeProvider Overview — Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/standard/datetime/timeprovider-overview) — Abstraksi waktu `System.TimeProvider` untuk logika SLA dan unit test deterministik.
- [Handling Concurrency Conflicts — EF Core Docs](https://learn.microsoft.com/en-us/ef/core/saving/concurrency) — Konfigurasi concurrency token, `rowversion`, dan penanganan `DbUpdateConcurrencyException`.
- [Policy-based authorization in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies) — Penerapan policy, requirement, dan otorisasi server-side berbasis claims.
- [Resource-based authorization in ASP.NET Core — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resourcebased) — Otorisasi terhadap dokumen spesifik seperti pemeriksaan pemilik PR dan level approval.
- [Handle errors in ASP.NET Core APIs — Microsoft Learn](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api) — Integrasi `IProblemDetailsService` dan standardisasi respons error API.
- [RFC 9457 · Problem Details for HTTP APIs](https://datatracker.ietf.org/doc/html/rfc9457) — Spesifikasi standar format error `application/problem+json`.
- [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) — Referensi risiko otorisasi tingkat objek (API1:2023) dan fungsi (API5:2023) pada API.

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada Milestone **M5** (`M5-F09`):

- [ ] Aturan matriks approval PR disimpan di tabel database (`ApprovalMatrixVersions` dan `ApprovalMatrixRules`) yang dapat dikelola `SystemAdmin`, dengan snapshot langkah (`DocumentApprovalSteps`) dibuat saat PR di-submit (`BR-05`, `M5-F09`).
- [ ] Perubahan PR setelah approval yang menaikkan total lebih dari 10% atau melewati batas level mengembalikan status ke `PendingApproval` dan mengulang seluruh approval, sementara penurunan nilai tidak mengulang approval (`BR-06`).
- [ ] Pembuat PR maupun approver yang sudah menyetujui level sebelumnya ditolak dengan `403 Forbidden` dan ProblemDetails `approval/self-approval-not-allowed`, termasuk melalui jalur delegasi (`BR-07`).
- [ ] Approval yang tertunda lebih dari 2 hari kerja otomatis dieskalasi lewat `BackgroundService` dengan `TimeProvider` dan kalender hari kerja, lalu memicu notifikasi idempotent melalui Outbox (`BR-08`, `M5-F09`).
- [ ] Delegasi sementara memvalidasi jendela aktif di database dan mencatat `ActorId`, `OnBehalfOfId`, waktu UTC, serta transisi status di audit trail append-only (`M5-F09`).

---

← [51 · Aspire lanjutan & cloud-native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · UI internal dengan Razor Pages & Blazor SSR (opsional)](../53-ui-internal-razor-pages-dan-blazor/README.md) →
