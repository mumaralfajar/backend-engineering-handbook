using System.Text.RegularExpressions;

var builder = WebApplication.CreateBuilder(args);
var state = new ObsState();
builder.Services.AddSingleton(state);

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

app.MapPost("/api/v1/obs/so/trace", (SoTraceRequest req, HttpRequest http, ObsState s) =>
{
    string traceId = ExtractTraceId(http.Headers["traceparent"].ToString());
    Interlocked.Increment(ref s.ConfirmedCount);
    string maskedPic = MaskPhone(req.PicPhone);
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

public sealed record SoTraceRequest(string SoNumber, string PicPhone);

public partial class Program;
