using System.Text.Json;
using Belajar.ResilienceApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<CourierIntegrationService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/courier/dispatch", (DispatchReq req, CourierIntegrationService svc) =>
{
    try
    {
        return Results.Ok(svc.DispatchToCourier(req.DeliveryOrderNo, req.TransientFailures, req.AlwaysFail));
    }
    catch (InvalidOperationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 503, title: "Circuit breaker terbuka");
    }
});

app.MapPost("/api/v1/courier/webhook", async (HttpRequest http, CourierIntegrationService svc) =>
{
    using var reader = new StreamReader(http.Body);
    string rawBody = await reader.ReadToEndAsync();
    string? sig = http.Headers["X-Signature"].FirstOrDefault();
    var payload = JsonSerializer.Deserialize<WebhookPayload>(rawBody, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;

    try
    {
        bool processed = svc.ProcessWebhook(payload.EventId, payload.DeliveryOrderNo, payload.Status, rawBody, sig);
        return Results.Ok(new { processed, totalProcessed = svc.WebhookProcessCount });
    }
    catch (UnauthorizedAccessException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 401, title: "Webhook unauthorized");
    }
});

app.MapGet("/api/v1/courier/do/{doNo}", (string doNo, CourierIntegrationService svc) =>
    svc.GetDoStatus(doNo) is string st ? Results.Ok(new { doNo, status = st }) : Results.NotFound());

app.Run();

public sealed record DispatchReq(string DeliveryOrderNo, int TransientFailures = 0, bool AlwaysFail = false);
public sealed record WebhookPayload(string EventId, string DeliveryOrderNo, string Status);
public partial class Program;
