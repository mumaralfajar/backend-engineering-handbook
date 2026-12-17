var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/health/live", () => Results.Ok(new { status = "ok" }));
app.MapGet("/health/ready", () => Results.Ok(new { status = "ready" }));

app.MapGet("/api/v1/docker/audit", () =>
{
    string dir = AppContext.BaseDirectory;
    string? kodeDir = FindParentContaining(dir, "Dockerfile");
    if (kodeDir is null)
    {
        return Results.NotFound();
    }

    string dockerfile = File.ReadAllText(Path.Combine(kodeDir, "Dockerfile"));
    string dockerignore = File.ReadAllText(Path.Combine(kodeDir, ".dockerignore"));

    bool chiseled = dockerfile.Contains("noble-chiseled", StringComparison.Ordinal);
    bool nonRoot = dockerfile.Contains("USER $APP_UID", StringComparison.Ordinal);
    bool multiStage = dockerfile.Contains("AS build", StringComparison.Ordinal) && dockerfile.Contains("AS final", StringComparison.Ordinal);
    bool ignoreClean = dockerignore.Contains("bin/", StringComparison.Ordinal) && dockerignore.Contains("obj/", StringComparison.Ordinal);

    return Results.Ok(new
    {
        chiseled,
        nonRoot,
        multiStage,
        ignoreClean,
        compliant = chiseled && nonRoot && multiStage && ignoreClean
    });
});

app.Run();

static string? FindParentContaining(string start, string fileName)
{
    var cur = new DirectoryInfo(start);
    while (cur is not null)
    {
        if (File.Exists(Path.Combine(cur.FullName, fileName))) return cur.FullName;
        cur = cur.Parent;
    }
    return null;
}

public partial class Program;
