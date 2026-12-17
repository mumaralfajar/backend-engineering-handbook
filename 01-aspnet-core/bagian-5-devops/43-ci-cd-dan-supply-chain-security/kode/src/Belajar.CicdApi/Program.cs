var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapPost("/api/v1/cicd/evaluate", (CicdGateRequest req) =>
{
    List<string> reasons = [];
    if (req.DomainCoveragePct < 80.0) reasons.Add("Coverage domain di bawah 80%");
    if (req.HighOrCriticalVulns > 0 && !req.HasWaiver) reasons.Add("Ada vulnerability high/critical tanpa waiver");
    if (!req.HasSbom) reasons.Add("SBOM belum tersedia");
    if (!req.CosignSigned) reasons.Add("Image belum ditandatangani cosign");
    if (string.IsNullOrWhiteSpace(req.ImageRef) || !req.ImageRef.Contains("@sha256:", StringComparison.Ordinal))
        reasons.Add("Image wajib memakai digest @sha256:");

    return Results.Ok(new { Passed = reasons.Count == 0, Reasons = reasons });
});

app.Run();

public sealed record CicdGateRequest(
    double DomainCoveragePct,
    int HighOrCriticalVulns,
    bool HasWaiver,
    bool HasSbom,
    bool CosignSigned,
    string ImageRef);

public partial class Program;
