using Belajar.PerfApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<SpanBomParser>();
builder.Services.AddSingleton<AsyncBackpressureRunner>();
builder.Services.AddSingleton<SqlPoolAdvisor>();

var app = builder.Build();

app.MapPost("/api/v1/perf/bom/parse-span", (ParseBomRequest req, SpanBomParser parser) =>
{
    try
    {
        return Results.Ok(parser.ParseLine(req.Line));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Format BOM Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
});

app.MapPost("/api/v1/perf/benchmark/async-batch", async (int? tasks, AsyncBackpressureRunner runner) =>
    Results.Ok(await runner.RunBatchAsync(tasks ?? 100)));

app.MapGet("/api/v1/perf/pool/recommendation", (int? cpuCores, SqlPoolAdvisor advisor) =>
    Results.Ok(advisor.Recommend(cpuCores ?? 8)));

app.Run();

public sealed record ParseBomRequest(string Line);

public partial class Program;
