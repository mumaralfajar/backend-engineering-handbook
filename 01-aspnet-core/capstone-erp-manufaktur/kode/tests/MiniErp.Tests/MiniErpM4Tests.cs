using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace MiniErp.Tests;

public sealed class MiniErpM4Tests
{
    private static WebApplicationFactory<Program> CreateFactory()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"erp_m4_{Guid.NewGuid():N}.db");
        return new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            b.UseSetting("ConnectionStrings:MiniErp", $"Data Source={dbFile}"));
    }

    [Fact]
    public async Task ArtefakDevopsM4DockerfileHelmBicepDanRunbookTerverifikasi()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();

        var res = await client.GetAsync("/api/v1/m4/ops/verify-artifacts");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("allExist").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("dockerChiseledNonRoot").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("helmHasRollingUpdateAndProbes").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("bicepHasManagedIdentity").GetBoolean());
    }

    [Fact]
    public async Task HealthReadinessDbDownTraceSoMetricsExpandContractDanFlagBerjalan()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);

        await client.PostAsync("/api/v1/m4/db/toggle?reachable=false", null);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/health/ready")).StatusCode);
        await client.PostAsync("/api/v1/m4/db/toggle?reachable=true", null);

        string traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        using var traceReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/m4/trace/confirm-so");
        traceReq.Headers.Add("traceparent", $"00-{traceId}-00f067aa0ba902b7-01");
        traceReq.Content = JsonContent.Create(new { soNumber = "SO-M4-100" });
        var traceRes = await client.SendAsync(traceReq);
        Assert.Equal(HttpStatusCode.OK, traceRes.StatusCode);

        using var traceDoc = JsonDocument.Parse(await traceRes.Content.ReadAsStringAsync());
        Assert.Equal(traceId, traceDoc.RootElement.GetProperty("traceId").GetString());
        Assert.Equal(5, traceDoc.RootElement.GetProperty("spans").GetArrayLength());

        string metrics = await (await client.GetAsync("/api/v1/m4/metrics")).Content.ReadAsStringAsync();
        Assert.Contains("minierp_sales_orders_confirmed_total 1", metrics);

        var safeSql = await client.PostAsJsonAsync("/api/v1/m4/ops/migrations/check", new { sql = "ALTER TABLE customers ADD street NVARCHAR(200) NULL;" });
        using var safeDoc = JsonDocument.Parse(await safeSql.Content.ReadAsStringAsync());
        Assert.True(safeDoc.RootElement.GetProperty("safe").GetBoolean());

        var dropSql = await client.PostAsJsonAsync("/api/v1/m4/ops/migrations/check", new { sql = "ALTER TABLE customers DROP COLUMN address;" });
        using var dropDoc = JsonDocument.Parse(await dropSql.Content.ReadAsStringAsync());
        Assert.False(dropDoc.RootElement.GetProperty("safe").GetBoolean());

        var flagRes = await client.GetAsync("/api/v1/m4/ops/flags/mrp-v2");
        using var flagDoc = JsonDocument.Parse(await flagRes.Content.ReadAsStringAsync());
        Assert.True(flagDoc.RootElement.GetProperty("enabled").GetBoolean());
    }
}
