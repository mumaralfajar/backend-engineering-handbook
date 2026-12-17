using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<CoretaxPjapService>();
builder.Services.AddSingleton<SatusehatFhirService>();
builder.Services.AddSingleton<HostToHostBatchService>();

var app = builder.Build();

app.MapPost("/api/indo/coretax/submit", (CoretaxSubmitRequest req, CoretaxPjapService svc) =>
    svc.Submit(req));

app.MapPost("/api/indo/satusehat/encounter", (SatusehatEncounterRequest req, SatusehatFhirService svc) =>
    Results.Ok(svc.CreateEncounter(req)));

app.MapPost("/api/indo/h2h/batch", (HostToHostBatchRequest req, HostToHostBatchService svc) =>
    Results.Ok(svc.CreateOrGetBatch(req)));

app.Run();

public partial class Program;

public sealed record CoretaxSubmitRequest(
    string InvoiceNo,
    string SubmissionId,
    string Npwp16,
    string Nitku22,
    decimal DppIdr);

public sealed record SatusehatEncounterRequest(string PatientNik, string PatientName, string OrgId);

public sealed record HostToHostBatchRequest(string BatchId, List<SupplierPaymentLine> Lines);

public sealed record SupplierPaymentLine(string SupplierCode, string BankAccount, decimal AmountIdr);

public sealed class CoretaxPjapService
{
    private readonly ConcurrentDictionary<string, string> _submissions = new();

    public IResult Submit(CoretaxSubmitRequest req)
    {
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
        return Results.Accepted($"/api/indo/coretax/{req.SubmissionId}", new
        {
            taxCode = "04",
            invoiceNo = req.InvoiceNo,
            submissionId = req.SubmissionId,
            status = "Approved",
            ppnIdr = Math.Round(req.DppIdr * 0.11m, 2, MidpointRounding.AwayFromZero),
        });
    }
}

public sealed class SatusehatFhirService
{
    public object CreateEncounter(SatusehatEncounterRequest req)
    {
        var token = $"Bearer satusehat-{req.OrgId}";
        var patientResource = new
        {
            resourceType = "Patient",
            identifier = new[] { new { system = "https://fhir.kemkes.go.id/id/nik", value = req.PatientNik } },
            name = new[] { new { text = req.PatientName } },
        };
        var encounterResource = new
        {
            resourceType = "Encounter",
            status = "in-progress",
            subject = new { reference = $"Patient/{req.PatientNik}" },
            serviceProvider = new { reference = $"Organization/{req.OrgId}" },
        };
        return new { tokenIssued = token, patient = patientResource, encounter = encounterResource };
    }
}

public sealed class HostToHostBatchService
{
    private readonly ConcurrentDictionary<string, object> _batches = new();

    public object CreateOrGetBatch(HostToHostBatchRequest req) =>
        _batches.GetOrAdd(req.BatchId, _ =>
        {
            var raw = string.Join(";", req.Lines.Select(l => $"{l.SupplierCode}:{l.BankAccount}:{l.AmountIdr:F2}"));
            var checksum = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
            var total = req.Lines.Sum(l => l.AmountIdr);
            return new { batchId = req.BatchId, lineCount = req.Lines.Count, totalIdr = total, sha256 = checksum };
        });
}
