using Belajar.MicroApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<SalesReservationSagaService>();
builder.Services.AddSingleton<YarpRoutePolicy>();

var app = builder.Build();

app.MapPost("/api/v1/micro/inventory/toggle", (bool online, SalesReservationSagaService saga) =>
    Results.Ok(new { InventoryOnline = saga.SetInventoryOnline(online) }));

app.MapPost("/api/v1/micro/sales-orders/confirm", (ConfirmOrderRequest req, SalesReservationSagaService saga) =>
    Results.Ok(saga.ConfirmSalesOrder(req)));

app.MapPost("/api/v1/micro/outbox/flush", (SalesReservationSagaService saga) =>
    Results.Ok(new { FlushedCount = saga.FlushPendingOutbox() }));

app.MapGet("/api/v1/micro/sales-orders/{soNumber}/status", (string soNumber, SalesReservationSagaService saga) =>
    Results.Ok(new { SoNumber = soNumber, Status = saga.GetOrderStatus(soNumber) }));

app.MapGet("/api/v1/micro/yarp/resolve", (string path, YarpRoutePolicy yarp) =>
    Results.Ok(new { Path = path, Cluster = yarp.ResolveCluster(path) }));

app.Run();

public partial class Program;
