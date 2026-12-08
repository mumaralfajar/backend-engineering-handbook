// File: solusi/latihan-3/Latihan3.Api/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});

builder.Services.AddScoped<AuditBatchToken>();
builder.Services.AddSingleton<StockAuditMonitor>();

var app = builder.Build();
app.MapGet("/api/v1/audit/run", (StockAuditMonitor monitor) =>
    Results.Ok(new { BatchId = monitor.ExecuteOnce() }));

app.Run();

public sealed class AuditBatchToken
{
    public Guid BatchId { get; } = Guid.NewGuid();
}

public sealed class StockAuditMonitor(IServiceScopeFactory scopeFactory)
{
    public Guid ExecuteOnce()
    {
        using var scope = scopeFactory.CreateScope();
        var token = scope.ServiceProvider.GetRequiredService<AuditBatchToken>();
        return token.BatchId;
    }
}

public partial class Program;
