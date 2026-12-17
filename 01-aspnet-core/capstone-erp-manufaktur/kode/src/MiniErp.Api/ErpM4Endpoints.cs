namespace MiniErp.Api;

public sealed record M4TraceSoRequest(string SoNumber);
public sealed record M4MigrationCheckRequest(string Sql);

public static class ErpM4Endpoints
{
    public static void MapErpM4Endpoints(this WebApplication app)
    {
        app.MapGet("/health/live", () => Results.Ok(new { status = "Healthy" }));

        app.MapGet("/health/ready", (ErpM4DevopsOpsService svc) =>
            svc.DbReachable
                ? Results.Ok(new { status = "Ready", database = "up" })
                : Results.Json(new { status = "Unhealthy", database = "unreachable" }, statusCode: StatusCodes.Status503ServiceUnavailable));

        var g = app.MapGroup("/api/v1/m4");

        g.MapPost("/db/toggle", (bool reachable, ErpM4DevopsOpsService svc) =>
        {
            svc.DbReachable = reachable;
            return Results.Ok(new { svc.DbReachable });
        });

        g.MapGet("/metrics", (ErpM4DevopsOpsService svc) =>
            Results.Text(svc.FormatPrometheusMetrics(), "text/plain; version=0.0.4"));

        g.MapPost("/trace/confirm-so", (M4TraceSoRequest req, HttpRequest http, ErpM4DevopsOpsService svc) =>
        {
            string traceId = svc.ExtractTraceId(http.Headers["traceparent"].ToString());
            return Results.Ok(svc.TraceConfirmSo(traceId, req.SoNumber));
        });

        g.MapGet("/ops/verify-artifacts", (ErpM4DevopsOpsService svc) =>
            Results.Ok(svc.VerifyM4Artifacts()));

        g.MapPost("/ops/migrations/check", (M4MigrationCheckRequest req, ErpM4DevopsOpsService svc) =>
            Results.Ok(svc.CheckExpandContract(req.Sql)));

        g.MapGet("/ops/flags/{key}", (string key, ErpM4DevopsOpsService svc) =>
            Results.Ok(svc.GetFlag(key)));
    }
}
