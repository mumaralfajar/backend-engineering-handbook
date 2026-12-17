var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<AspireManifestService>();

var app = builder.Build();

app.MapPost("/api/aspire/validate", (AspireTopologyRequest req, AspireManifestService svc) =>
    Results.Ok(svc.ValidateTopology(req)));

app.MapGet("/api/aspire/defaults-check", (bool otel, bool resilience, bool health, AspireManifestService svc) =>
    Results.Ok(svc.ValidateServiceDefaults(otel, resilience, health)));

app.Run();

public partial class Program;

public sealed record AspireResourceDef(string Name, string Kind, List<string> WaitFor);

public sealed record AspireTopologyRequest(List<AspireResourceDef> Resources);

public sealed class AspireManifestService
{
    public object ValidateTopology(AspireTopologyRequest req)
    {
        var names = req.Resources.Select(r => r.Name).ToHashSet();
        var missingDeps = new List<string>();
        foreach (var r in req.Resources)
        {
            foreach (var dep in r.WaitFor)
            {
                if (!names.Contains(dep))
                {
                    missingDeps.Add($"{r.Name}->{dep}");
                }
            }
        }
        var hasSimulators = req.Resources.Any(r => r.Kind is "node-simulator" or "python-worker");
        return new
        {
            valid = missingDeps.Count == 0,
            missingDeps,
            polyglotEnabled = hasSimulators,
        };
    }

    public object ValidateServiceDefaults(bool otel, bool resilience, bool health) =>
        new { productionReady = otel && resilience && health };
}
