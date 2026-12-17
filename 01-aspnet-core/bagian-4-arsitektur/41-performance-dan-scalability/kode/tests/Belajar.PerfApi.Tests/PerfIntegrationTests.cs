using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.PerfApi.Tests;

public sealed class PerfIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task SpanParserBatchAsyncDanSqlPoolBerjalanSesuaiSla()
    {
        using var client = factory.CreateClient();

        var bomRes = await client.PostAsJsonAsync("/api/v1/perf/bom/parse-span", new { line = "FG-CHAIR-01|RM-STL-01|4.5" });
        Assert.Equal(HttpStatusCode.OK, bomRes.StatusCode);
        var bom = await bomRes.Content.ReadFromJsonAsync<ParsedBomLine>();
        Assert.NotNull(bom);
        Assert.Equal(4.5m, bom.Qty);

        var batchRes = await client.PostAsync("/api/v1/perf/benchmark/async-batch?tasks=100", null);
        Assert.Equal(HttpStatusCode.OK, batchRes.StatusCode);
        var summary = await batchRes.Content.ReadFromJsonAsync<AsyncBatchSummary>();
        Assert.NotNull(summary);
        Assert.Equal(100, summary.Completed);
        Assert.True(summary.WithinSla);

        var poolRes = await client.GetFromJsonAsync<SqlPoolRecommendation>("/api/v1/perf/pool/recommendation?cpuCores=16");
        Assert.NotNull(poolRes);
        Assert.Equal(40, poolRes.RecommendedMaxPoolSize);
    }
}
