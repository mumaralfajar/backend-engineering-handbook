using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.InternalUi.Tests;

public sealed class InternalUiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public InternalUiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task SsrPageRequiresEntraOidAndValidatesAntiForgeryOnApprove()
    {
        var unauth = await _client.GetAsync("/ui/pr-approvals");
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        var req = new HttpRequestMessage(HttpMethod.Get, "/ui/pr-approvals");
        req.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        req.Headers.Add("X-Entra-Role", "Approver");
        var htmlRes = await _client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, htmlRes.StatusCode);
        var html = await htmlRes.Content.ReadAsStringAsync();
        Assert.Contains("Approval PR Internal", html);
        Assert.Contains("PR-01", html);

        var badPost = new HttpRequestMessage(HttpMethod.Post, "/ui/pr-approvals/PR-01/approve");
        badPost.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.SendAsync(badPost)).StatusCode);

        var okPost = new HttpRequestMessage(HttpMethod.Post, "/ui/pr-approvals/PR-01/approve");
        okPost.Headers.Add("X-Entra-Oid", "oid-mgr-01");
        okPost.Headers.Add("X-AntiForgery-Token", "valid-antiforgery-token");
        Assert.Equal(HttpStatusCode.OK, (await _client.SendAsync(okPost)).StatusCode);
    }
}
