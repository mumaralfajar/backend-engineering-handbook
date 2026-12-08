// File: solusi/latihan-4/Latihan4.Api/Program.cs
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<IPolicyThreshold>(sp =>
{
    var limit = sp.GetRequiredService<IConfiguration>().GetValue<decimal>("Approval:MaxAutoApproveIdr");
    return new ConfiguredPolicyThreshold(limit);
});
builder.Services.AddScoped<ApprovalService>();

var app = builder.Build();
app.MapGet("/api/v1/pr/evaluate", (decimal amount, ApprovalService svc) =>
    Results.Ok(svc.Evaluate(amount)));

app.Run();

public interface IPolicyThreshold
{
    decimal MaxAutoApproveIdr { get; }
}

public sealed class ConfiguredPolicyThreshold(decimal maxAutoApproveIdr) : IPolicyThreshold
{
    public decimal MaxAutoApproveIdr => maxAutoApproveIdr;
}

public sealed record ApprovalDecision(bool AutoApproved, decimal ThresholdIdr, DateTimeOffset EvaluatedAtUtc);

public sealed class ApprovalService(IPolicyThreshold threshold, TimeProvider timeProvider)
{
    public ApprovalDecision Evaluate(decimal totalAmountIdr) =>
        new(
            AutoApproved: totalAmountIdr <= threshold.MaxAutoApproveIdr,
            ThresholdIdr: threshold.MaxAutoApproveIdr,
            EvaluatedAtUtc: timeProvider.GetUtcNow());
}

public partial class Program;
