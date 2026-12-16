using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.JobsApi.Tests;

public sealed class JobsIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public JobsIntegrationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task MrpBr22LockAntiGandaDanSweepReservation14HariBerjalanBenar()
    {
        var svc = _factory.Services.GetRequiredService<ErpMrpJobService>();
        HttpClient client = _factory.CreateClient();

        HttpResponseMessage res = await client.PostAsync("/api/v1/jobs/mrp/run", null);
        res.EnsureSuccessStatusCode();
        MrpRunResult mrp = (await res.Content.ReadFromJsonAsync<MrpRunResult>())!;
        Assert.Equal(140m, mrp.Suggestions.Single(s => s.ItemCode == "KM-01").PlannedQty);
        Assert.Equal(2.5m, mrp.Suggestions.Single(s => s.ItemCode == "JATI-PAPAN").PlannedQty);

        Assert.True(svc.TryAcquireLock("pod-a", TimeSpan.FromMinutes(5)));
        var conflictReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/jobs/mrp/run");
        conflictReq.Headers.Add("X-Instance-Id", "pod-b");
        HttpResponseMessage conflictRes = await client.SendAsync(conflictReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        svc.ReleaseLock("pod-a");

        HttpResponseMessage sweepRes = await client.PostAsync("/api/v1/jobs/reservations/sweep", null);
        sweepRes.EnsureSuccessStatusCode();
        string sweepJson = await sweepRes.Content.ReadAsStringAsync();
        Assert.Contains("\"releasedCount\":1", sweepJson);
    }
}
