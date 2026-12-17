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
