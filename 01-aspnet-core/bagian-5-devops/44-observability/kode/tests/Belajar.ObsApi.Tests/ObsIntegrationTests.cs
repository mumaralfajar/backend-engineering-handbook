using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.ObsApi.Tests;

public sealed class ObsIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ReadinessFailSaatDbDownTraceMaskingDanPrometheusBerjalan()
    {
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);

        await client.PostAsync("/api/v1/obs/db/toggle?reachable=false", null);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/health/ready")).StatusCode);
        await client.PostAsync("/api/v1/obs/db/toggle?reachable=true", null);

        string traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/obs/so/trace");
        req.Headers.Add("traceparent", $"00-{traceId}-00f067aa0ba902b7-01");
        req.Content = JsonContent.Create(new { soNumber = "SO-M44-01", picPhone = "081234567890" });
        var traceRes = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, traceRes.StatusCode);

        using var doc = JsonDocument.Parse(await traceRes.Content.ReadAsStringAsync());
        Assert.Equal(traceId, doc.RootElement.GetProperty("traceId").GetString());
        Assert.Equal("********7890", doc.RootElement.GetProperty("maskedPic").GetString());

        string metrics = await (await client.GetAsync("/metrics")).Content.ReadAsStringAsync();
        Assert.Contains("minierp_sales_orders_confirmed_total 1", metrics);

        var exported = factory.Services.GetRequiredService<List<Activity>>();
        Activity[] snapshot;
        lock (exported) { snapshot = exported.ToArray(); }
        Activity soSpan = Assert.Single(snapshot, a => a.OperationName == "so.confirm");
        Assert.Equal(traceId, soSpan.TraceId.ToString());
        Assert.Equal("********7890", soSpan.GetTagItem("pic.phone.masked")?.ToString());
        Assert.DoesNotContain(soSpan.TagObjects, t => (t.Value?.ToString() ?? "").Contains("081234567890"));
    }
}
