using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Text.RegularExpressions;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;

var builder = WebApplication.CreateBuilder(args);
var state = new ObsState();
var telemetry = new ObsTelemetry();
var exportedActivities = new List<Activity>();
var exportedMetrics = new List<OpenTelemetry.Metrics.Metric>();

builder.Services.AddSingleton(state);
builder.Services.AddSingleton(telemetry);
builder.Services.AddSingleton(exportedActivities);
builder.Services.AddSingleton(exportedMetrics);

// Exporter in-memory: lab offline tanpa OTLP Collector. Di production ganti dengan AddOtlpExporter().
builder.Services.AddOpenTelemetry()
    .WithTracing(t => t
        .AddSource(ObsTelemetry.SourceName)
        .AddAspNetCoreInstrumentation()
        .AddInMemoryExporter(exportedActivities))
    .WithMetrics(m => m
        .AddMeter(ObsTelemetry.SourceName)
        .AddInMemoryExporter(exportedMetrics));

var app = builder.Build();

app.MapGet("/health/live", () => Results.Ok(new { status = "Healthy" }));

app.MapGet("/health/ready", (ObsState s) =>
    s.DbReachable
        ? Results.Ok(new { status = "Ready", database = "up" })
        : Results.Json(new { status = "Unhealthy", database = "unreachable" }, statusCode: StatusCodes.Status503ServiceUnavailable));

app.MapPost("/api/v1/obs/db/toggle", (bool reachable, ObsState s) =>
{
    s.DbReachable = reachable;
    return Results.Ok(new { s.DbReachable });
});

app.MapPost("/api/v1/obs/so/trace", (SoTraceRequest req, HttpRequest http, ObsState s, ObsTelemetry tel) =>
{
    string traceparent = http.Headers["traceparent"].ToString();
    string maskedPic = MaskPhone(req.PicPhone);

    ActivityContext parentContext = default;
    if (!string.IsNullOrEmpty(traceparent))
    {
        ActivityContext.TryParse(traceparent, null, out parentContext);
    }

    using Activity? span = tel.ActivitySource.StartActivity("so.confirm", ActivityKind.Server, parentContext);
    // Hanya atribut non-PII: nomor telepon mentah TIDAK PERNAH masuk ke span.
    span?.SetTag("so.number", req.SoNumber);
    span?.SetTag("pic.phone.masked", maskedPic);

    Interlocked.Increment(ref s.ConfirmedCount);
    tel.ConfirmedOrders.Add(1);

    string traceId = span?.TraceId.ToString() ?? ExtractTraceId(traceparent);
    return Results.Ok(new
    {
        traceId,
        soNumber = req.SoNumber,
        maskedPic,
        spans = new[] { "yarp", "minierp-monolith", "inventory-service", "sql-db", "service-bus" }
    });
});

app.MapGet("/metrics", (ObsState s) =>
{
    string body = $"""
        # HELP minierp_sales_orders_confirmed_total Total SO terkonfirmasi
        # TYPE minierp_sales_orders_confirmed_total counter
        minierp_sales_orders_confirmed_total {s.ConfirmedCount}
        """;
    return Results.Text(body, "text/plain; version=0.0.4");
});

app.MapGet("/api/v1/obs/slo", (double? successRatePct, double? p95Ms) =>
{
    double sr = successRatePct ?? 99.8;
    double lat = p95Ms ?? 110.0;
    return Results.Ok(new { successRatePct = sr, p95Ms = lat, sloMet = sr >= 99.5 && lat <= 250.0 });
});

app.Run();

static string ExtractTraceId(string header)
{
    var parts = header.Split('-');
    if (parts.Length >= 2 && Regex.IsMatch(parts[1], "^[0-9a-fA-F]{32}$")) return parts[1];
    return Guid.NewGuid().ToString("N");
}

static string MaskPhone(string phone)
    => phone.Length <= 4 ? "****" : new string('*', phone.Length - 4) + phone[^4..];

public sealed class ObsState
{
    public bool DbReachable { get; set; } = true;
    public int ConfirmedCount;
}

public sealed class ObsTelemetry
{
    public const string SourceName = "MiniErp.ObsApi";

    public ActivitySource ActivitySource { get; } = new(SourceName, "1.0.0");
    public Meter Meter { get; }
    public Counter<long> ConfirmedOrders { get; }

    public ObsTelemetry()
    {
        Meter = new Meter(SourceName, "1.0.0");
        ConfirmedOrders = Meter.CreateCounter<long>("minierp_sales_orders_confirmed_total");
    }
}

public sealed record SoTraceRequest(string SoNumber, string PicPhone);

public partial class Program;
