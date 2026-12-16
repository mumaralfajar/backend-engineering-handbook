using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.AuthzApi.Tests;

public sealed class AuthzIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public AuthzIntegrationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task MatriksPrSodDanIsolasiCompanyDitegakkan()
    {
        HttpClient client = _factory.CreateClient();

        var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/prs")
        {
            Content = JsonContent.Create(new { totalAmount = 43_000_000m })
        };
        createReq.Headers.Add("X-Actor-Sub", "spv-jrf-1");
        createReq.Headers.Add("X-Actor-Role", "SupervisorPurchasing");
        createReq.Headers.Add("X-Actor-Company", "JRF");
        HttpResponseMessage createRes = await client.SendAsync(createReq);
        createRes.EnsureSuccessStatusCode();
        PurchaseRequisition pr = (await createRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!;
        Assert.Equal(["SupervisorPurchasing", "ManajerPurchasing"], pr.RequiredLevels);

        var selfApprove = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        selfApprove.Headers.Add("X-Actor-Sub", "spv-jrf-1");
        selfApprove.Headers.Add("X-Actor-Role", "SupervisorPurchasing");
        selfApprove.Headers.Add("X-Actor-Company", "JRF");
        HttpResponseMessage selfRes = await client.SendAsync(selfApprove);
        Assert.Equal(HttpStatusCode.Forbidden, selfRes.StatusCode);
        using var pd = JsonDocument.Parse(await selfRes.Content.ReadAsStringAsync());
        Assert.Equal("approval/self-approval-not-allowed", pd.RootElement.GetProperty("type").GetString());

        var spv2Approve = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        spv2Approve.Headers.Add("X-Actor-Sub", "spv-jrf-2");
        spv2Approve.Headers.Add("X-Actor-Role", "SupervisorPurchasing");
        spv2Approve.Headers.Add("X-Actor-Company", "JRF");
        (await client.SendAsync(spv2Approve)).EnsureSuccessStatusCode();

        var spv3ForMgr = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        spv3ForMgr.Headers.Add("X-Actor-Sub", "spv-jrf-3");
        spv3ForMgr.Headers.Add("X-Actor-Role", "SupervisorPurchasing");
        spv3ForMgr.Headers.Add("X-Actor-Company", "JRF");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(spv3ForMgr)).StatusCode);

        var mgrApprove = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        mgrApprove.Headers.Add("X-Actor-Sub", "mgr-jrf-1");
        mgrApprove.Headers.Add("X-Actor-Role", "ManajerPurchasing");
        mgrApprove.Headers.Add("X-Actor-Company", "JRF");
        HttpResponseMessage finalRes = await client.SendAsync(mgrApprove);
        finalRes.EnsureSuccessStatusCode();
        Assert.Equal("Approved", (await finalRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!.Status);

        var crossCompany = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pos/PO-ROTAN-001");
        crossCompany.Headers.Add("X-Actor-Company", "JRF");
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(crossCompany)).StatusCode);
    }
}
