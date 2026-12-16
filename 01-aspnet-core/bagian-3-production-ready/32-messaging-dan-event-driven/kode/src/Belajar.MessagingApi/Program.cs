using Belajar.MessagingApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ErpOutboxBrokerService>();

var app = builder.Build();

app.MapPost("/api/v1/broker/status", (bool online, ErpOutboxBrokerService svc) =>
{
    svc.BrokerOnline = online;
    return Results.Ok(new { online = svc.BrokerOnline });
});

app.MapPost("/api/v1/gr/post-outbox", (PostGrEventRequest req, ErpOutboxBrokerService svc) =>
    Results.Ok(svc.PostGoodsReceiptWithOutbox(req.EventId, req.GrNumber, req.Value)));

app.MapPost("/api/v1/outbox/dispatch", (bool duplicate, ErpOutboxBrokerService svc) =>
    Results.Ok(new { dispatched = svc.DispatchPending(duplicate) }));

app.MapGet("/api/v1/messaging/stats", (ErpOutboxBrokerService svc) =>
    Results.Ok(new { journalCount = svc.JournalCount, dlqCount = svc.DlqCount }));

app.Run();

public sealed record PostGrEventRequest(string EventId, string GrNumber, decimal Value);
public partial class Program;
