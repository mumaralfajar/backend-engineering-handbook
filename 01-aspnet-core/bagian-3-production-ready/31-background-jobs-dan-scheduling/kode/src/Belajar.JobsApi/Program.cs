using Belajar.JobsApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpMrpJobService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/jobs/mrp/run", (HttpRequest req, ErpMrpJobService svc) =>
{
    string instanceId = req.Headers["X-Instance-Id"].FirstOrDefault() ?? "worker-1";
    try
    {
        return Results.Ok(svc.RunMrp(instanceId));
    }
    catch (InvalidOperationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 409, title: "Konflik lock job MRP");
    }
});

app.MapPost("/api/v1/jobs/reservations/sweep", (ErpMrpJobService svc) =>
    Results.Ok(new { releasedCount = svc.SweepExpiredReservations() }));

app.Run();

public partial class Program;
