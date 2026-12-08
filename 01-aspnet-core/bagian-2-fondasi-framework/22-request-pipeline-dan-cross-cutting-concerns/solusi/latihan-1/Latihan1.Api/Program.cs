// File: solusi/latihan-1/Latihan1.Api/Program.cs
using Latihan1.Api;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();

var app = builder.Build();

// Header keamanan dipasang lebih luar agar response 503 pun membawanya.
app.UseMiddleware<NoSniffMiddleware>();
app.UseMiddleware<MaintenanceMiddleware>();

app.MapGet("/health", () => TypedResults.Ok());
app.MapGet("/api/v1/work-orders", () => TypedResults.Ok(new[] { "WO-0001" }));

app.Run();

public partial class Program;
