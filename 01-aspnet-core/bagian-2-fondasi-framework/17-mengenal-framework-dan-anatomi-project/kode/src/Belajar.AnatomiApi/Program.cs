// File: src/Belajar.AnatomiApi/Program.cs
using Microsoft.AspNetCore.HttpOverrides;

// 1. Fase builder: menyiapkan DI container, configuration provider, logging, dan Kestrel.
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Secara default ASP.NET Core hanya memercayai proxy di loopback (127.0.0.1 / ::1).
});

var app = builder.Build();

// 2. Fase pipeline: urutan middleware menentukan bagaimana request diproses.
app.UseForwardedHeaders();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
}

// Middleware kustom menandai identitas layanan dan environment aktif di setiap respons.
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Service-Name"] = "mini-erp-anatomi";
    context.Response.Headers["X-App-Environment"] = app.Environment.EnvironmentName;
    await next();
});

// 3. Fase endpoint: mendaftarkan route Minimal APIs.
app.MapGet("/", (IConfiguration configuration) => Results.Ok(new
{
    Service = "Belajar.AnatomiApi",
    Company = configuration["CompanyProfile:Name"] ?? "PT Jati Rekaan Furnitama",
    Environment = app.Environment.EnvironmentName,
    Runtime = Environment.Version.ToString()
}));

app.MapGet("/health", (TimeProvider timeProvider) => Results.Ok(new
{
    Status = "Healthy",
    TimestampUtc = timeProvider.GetUtcNow()
}));

app.MapGet("/api/v1/items", () =>
{
    ItemSummary[] katalog =
    [
        new("RM-JATI-PAPAN", "Papan Kayu Jati Grade A", "m3", 8_600_000m),
        new("FG-KURSI-MAKAN", "Kursi Makan Jati Solid", "pcs", 950_000m)
    ];
    return Results.Ok(katalog);
});

app.MapGet("/api/v1/diagnostics/request-info", (HttpContext context) => Results.Ok(new
{
    Scheme = context.Request.Scheme,
    RemoteIp = context.Connection.RemoteIpAddress?.ToString() ?? "loopback-unknown",
    Environment = app.Environment.EnvironmentName
}));

app.Map("/error", () => Results.Problem(
    title: "Terjadi kesalahan internal",
    statusCode: StatusCodes.Status500InternalServerError));

// 4. Fase run: menyalakan Kestrel dan menunggu shutdown signal dari host.
app.Run();

public sealed record ItemSummary(string Code, string Name, string BaseUom, decimal StandardPriceIdr);

// Diekspos agar WebApplicationFactory<Program> pada project test dapat melakukan boot in-memory.
public partial class Program;
