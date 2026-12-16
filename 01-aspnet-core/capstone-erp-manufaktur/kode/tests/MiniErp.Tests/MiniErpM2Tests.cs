using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MiniErp.Api;
using Xunit;

namespace MiniErp.Tests;

public sealed class MiniErpM2Tests
{
    private sealed class MutableTime(DateTimeOffset init) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = init;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task AuthAuthzSecurityAuditRateLimitDanCachePolicyM2()
    {
        var clock = new MutableTime(new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        var sec = factory.Services.GetRequiredService<ErpM2AuthSecurityService>();
        HttpClient client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/m2/pos/PO-JRF-001")).StatusCode);

        string spvToken = sec.IssueToken("spv-jrf", "SupervisorPurchasing", "JRF");
        string mgrToken = sec.IssueToken("mgr-jrf", "ManajerPurchasing", "JRF");

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", spvToken);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/v1/m2/pos/PO-ROTAN-001")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync("/api/v1/m2/prs/PR-1/approve-manager?total=45000000", null)).StatusCode);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", mgrToken);
        (await client.PostAsync("/api/v1/m2/prs/PR-1/approve-manager?total=45000000", null)).EnsureSuccessStatusCode();

        for (int i = 0; i < 3; i++)
        {
            HttpResponseMessage ok = await client.PostAsJsonAsync("/api/v1/m2/contacts",
                new { customerId = "CUST-1", phone = "081234567890" });
            ok.EnsureSuccessStatusCode();
        }
        HttpResponseMessage rate429 = await client.PostAsJsonAsync("/api/v1/m2/contacts",
            new { customerId = "CUST-1", phone = "081234567890" });
        Assert.Equal(HttpStatusCode.TooManyRequests, rate429.StatusCode);
        Assert.True(rate429.Headers.Contains("Retry-After"));

        await client.GetAsync("/api/v1/m2/items/MM-160");
        await client.GetAsync("/api/v1/m2/items/MM-160");
        Assert.Equal(1, sec.ItemSourceReads);

        await client.PutAsJsonAsync("/api/v1/m2/items/MM-160", new { newPrice = 1_650_000m });
        string itemJson = await (await client.GetAsync("/api/v1/m2/items/MM-160")).Content.ReadAsStringAsync();
        Assert.Contains("1650000", itemJson);
        Assert.Contains(sec.GetAudits(), a => a.EntityId == "MM-160" && a.BeforeVal == "1500000" && a.AfterVal == "1650000");

        HttpResponseMessage stock = await client.GetAsync("/api/v1/m2/stock/MM-160/live");
        Assert.Contains("no-store", stock.Headers.CacheControl!.ToString());
    }

    [Fact]
    public async Task MrpOutboxWebhookCircuitBreakerBulk1000DanArchRuleM2()
    {
        var clock = new MutableTime(new DateTimeOffset(2026, 6, 30, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        var asyncSvc = factory.Services.GetRequiredService<ErpM2AsyncIntegrationService>();
        HttpClient client = factory.CreateClient();

        M2MrpResult mrp = (await (await client.PostAsync("/api/v1/m2/jobs/mrp/run", null)).Content.ReadFromJsonAsync<M2MrpResult>())!;
        Assert.Equal(140m, mrp.Km01PlannedWo);
        Assert.Equal(2.5m, mrp.JatiPlannedPr);

        asyncSvc.AcquireLockForTest("pod-other");
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync("/api/v1/m2/jobs/mrp/run", null)).StatusCode);
        asyncSvc.ReleaseLockForTest();

        asyncSvc.BrokerOnline = false;
        asyncSvc.StageGrOutbox("ev-m2-gr-1");
        Assert.Equal(0, asyncSvc.JournalCreatedCount);
        asyncSvc.BrokerOnline = true;
        asyncSvc.ReplayOutbox(duplicate: true);
        Assert.Equal(1, asyncSvc.JournalCreatedCount);

        asyncSvc.MarkPoison("ev-m2-poison");
        asyncSvc.StageGrOutbox("ev-m2-poison");
        Assert.Equal(1, asyncSvc.DlqCount);

        string whJson = """{"eventId":"wh-m2-1","deliveryOrderNo":"DO/JRF/1","status":"DELIVERED"}""";
        var badWh = new HttpRequestMessage(HttpMethod.Post, "/api/v1/m2/courier/webhook")
        {
            Content = new StringContent(whJson, Encoding.UTF8, "application/json")
        };
        badWh.Headers.Add("X-Signature", "bad");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(badWh)).StatusCode);

        string sig = asyncSvc.SignWebhookForTest(whJson);
        for (int i = 0; i < 2; i++)
        {
            var okWh = new HttpRequestMessage(HttpMethod.Post, "/api/v1/m2/courier/webhook")
            {
                Content = new StringContent(whJson, Encoding.UTF8, "application/json")
            };
            okWh.Headers.Add("X-Signature", sig);
            (await client.SendAsync(okWh)).EnsureSuccessStatusCode();
        }
        Assert.Equal(1, asyncSvc.WebhookHandledCount);

        for (int i = 0; i < 4; i++) asyncSvc.CallCourierOutbound(simulateFail: true);
        Assert.Throws<InvalidOperationException>(() => asyncSvc.CallCourierOutbound(simulateFail: false));

        var bad1000 = Enumerable.Range(1, 1000).Select(i => new M2BulkRow(i, $"ITM-{i:D4}", i == 500 ? -1m : 1000m)).ToList();
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await client.PostAsJsonAsync("/api/v1/m2/items/bulk-import", bad1000)).StatusCode);
        Assert.Equal(0, asyncSvc.ImportedCount);

        var good1000 = Enumerable.Range(1, 1000).Select(i => new M2BulkRow(i, $"ITM-{i:D4}", 1000m)).ToList();
        (await client.PostAsJsonAsync("/api/v1/m2/items/bulk-import", good1000)).EnsureSuccessStatusCode();
        Assert.Equal(1000, asyncSvc.ImportedCount);

        string url = asyncSvc.StorePdfAndSign("invoices/JRF/2026/06/INV-1.pdf", "%PDF-1.4\n%%EOF\n"u8.ToArray());
        (await client.GetAsync(url)).EnsureSuccessStatusCode();
        clock.Now = clock.Now.AddMinutes(16);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);

        foreach (FieldInfo f in typeof(ErpM2AuthSecurityService).GetFields(BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Instance))
        {
            Assert.DoesNotContain("DbContext", f.FieldType.Name);
        }
    }
}
