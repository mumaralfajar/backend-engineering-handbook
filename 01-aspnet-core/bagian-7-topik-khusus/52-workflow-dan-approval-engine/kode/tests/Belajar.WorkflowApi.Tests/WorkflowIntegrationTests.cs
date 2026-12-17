using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.WorkflowApi.Tests;

public sealed class WorkflowIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private readonly WebApplicationFactory<Program> _factory;

    public WorkflowIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task MultiLevelApprovalDelegasiAuditDanEskalasiBerfungsi()
    {
        await _client.PostAsJsonAsync("/api/workflow/pr/submit", new
        {
            docId = "PR-52-1",
            requesterId = "staf-ppic",
            amountIdr = 25_000_000m,
        });

        var self = await _client.PostAsJsonAsync("/api/workflow/pr/PR-52-1/approve", new { actorId = "staf-ppic" });
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);

        var l1 = await _client.PostAsJsonAsync("/api/workflow/pr/PR-52-1/approve", new
        {
            actorId = "deputi-purchasing",
            onBehalfOfId = "mgr-purchasing",
        });
        var l1Json = await l1.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Level1Approved", l1Json.GetProperty("status").GetString());

        var esc = await _client.PostAsync("/api/workflow/escalate?pendingBusinessDays=3", null);
        var escJson = await esc.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, escJson.GetProperty("escalatedCount").GetInt32());

        var engine = _factory.Services.GetRequiredService<ApprovalWorkflowEngine>();
        Assert.Contains(engine.AuditTrail, a => a.Contains("DelegatedFrom=mgr-purchasing"));
    }
}
