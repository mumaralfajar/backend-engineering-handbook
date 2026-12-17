using System.Text.RegularExpressions;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

var flags = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase)
{
    ["mrp-v2"] = true,
    ["coretax-auto-submit"] = false
};

app.MapPost("/api/v1/cloud/migrations/check", (SqlMigrationRequest req) =>
{
    bool destructive = Regex.IsMatch(req.Sql, @"\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b", RegexOptions.IgnoreCase);
    return Results.Ok(new { Safe = !destructive });
});

app.MapGet("/api/v1/cloud/flags/{key}", (string key) =>
    Results.Ok(new { Key = key, Enabled = flags.GetValueOrDefault(key, false) }));

app.MapGet("/api/v1/cloud/dr/verify-pitr", (int rpoMinutes, int rtoMinutes) =>
    Results.Ok(new { RpoMinutes = rpoMinutes, RtoMinutes = rtoMinutes, CompliantWithNfr12 = rpoMinutes <= 15 && rtoMinutes <= 60 }));

app.MapPost("/api/v1/cloud/bicep/validate", (BicepCheckRequest req) =>
{
    bool hasIdentity = req.BicepContent.Contains("SystemAssigned", StringComparison.Ordinal);
    bool noHardcodedSecret = !Regex.IsMatch(req.BicepContent, @"administratorLoginPassword\s*:\s*'[^']+'", RegexOptions.IgnoreCase);
    return Results.Ok(new { HasManagedIdentity = hasIdentity, NoHardcodedSecret = noHardcodedSecret, Valid = hasIdentity && noHardcodedSecret });
});

app.Run();

public sealed record SqlMigrationRequest(string Sql);
public sealed record BicepCheckRequest(string BicepContent);

public partial class Program;
