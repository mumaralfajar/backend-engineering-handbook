using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace Belajar.AuthzApi.Tests;

public sealed class AuthzTestFactory : WebApplicationFactory<Program>
{
    public const string TestSigningKey = "test-only-authz-signing-key-min-32-bytes!";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Auth:SigningKey"] = TestSigningKey,
                ["Auth:Issuer"] = "erp-authz-local",
                ["Auth:Audience"] = "erp-api",
            });
        });
    }

    public static string IssueToken(string sub, string role, string company)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(TestSigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: "erp-authz-local",
            audience: "erp-api",
            claims:
            [
                new Claim("sub", sub),
                new Claim("role", role),
                new Claim("company", company),
            ],
            expires: DateTime.UtcNow.AddMinutes(15),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public sealed class AuthzIntegrationTests : IClassFixture<AuthzTestFactory>
{
    private readonly AuthzTestFactory _factory;

    public AuthzIntegrationTests(AuthzTestFactory factory) => _factory = factory;

    private HttpClient CreateAuthenticatedClient(string sub, string role, string company)
    {
        HttpClient client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", AuthzTestFactory.IssueToken(sub, role, company));
        return client;
    }

    [Fact]
    public async Task RequestTanpaJwtDitolak401DanHeaderPalsuDiabaikan()
    {
        HttpClient anonClient = _factory.CreateClient();
        HttpResponseMessage unauth = await anonClient.PostAsJsonAsync("/api/v1/prs", new { totalAmount = 43_000_000m });
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        // Buat PR oleh spv-jrf-1
        HttpClient spv1 = CreateAuthenticatedClient("spv-jrf-1", "SupervisorPurchasing", "JRF");
        HttpResponseMessage createRes = await spv1.PostAsJsonAsync("/api/v1/prs", new { totalAmount = 43_000_000m });
        createRes.EnsureSuccessStatusCode();
        PurchaseRequisition pr = (await createRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!;

        // spv-jrf-2 menyetujui level 1
        HttpClient spv2 = CreateAuthenticatedClient("spv-jrf-2", "SupervisorPurchasing", "JRF");
        (await spv2.PostAsync($"/api/v1/prs/{pr.Id}/approve", null)).EnsureSuccessStatusCode();

        // spv-jrf-3 mencoba memalsukan header X-Actor-Role=ManajerPurchasing -> tetap ditolak 403!
        HttpClient spv3 = CreateAuthenticatedClient("spv-jrf-3", "SupervisorPurchasing", "JRF");
        var spoofed = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/prs/{pr.Id}/approve");
        spoofed.Headers.Add("X-Actor-Role", "ManajerPurchasing");
        spoofed.Headers.Add("X-Actor-Sub", "mgr-jrf-1");
        spoofed.Headers.Add("X-Actor-Company", "JRF");
        Assert.Equal(HttpStatusCode.Forbidden, (await spv3.SendAsync(spoofed)).StatusCode);
    }

    [Fact]
    public async Task MatriksPrSodDanIsolasiCompanyDitegakkan()
    {
        HttpClient spv1 = CreateAuthenticatedClient("spv-jrf-1", "SupervisorPurchasing", "JRF");
        HttpResponseMessage createRes = await spv1.PostAsJsonAsync("/api/v1/prs", new { totalAmount = 43_000_000m });
        createRes.EnsureSuccessStatusCode();
        PurchaseRequisition pr = (await createRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!;
        Assert.Equal(["SupervisorPurchasing", "ManajerPurchasing"], pr.RequiredLevels);

        HttpResponseMessage selfRes = await spv1.PostAsync($"/api/v1/prs/{pr.Id}/approve", null);
        Assert.Equal(HttpStatusCode.Forbidden, selfRes.StatusCode);
        using var pd = JsonDocument.Parse(await selfRes.Content.ReadAsStringAsync());
        Assert.Equal("approval/self-approval-not-allowed", pd.RootElement.GetProperty("type").GetString());

        HttpClient spv2 = CreateAuthenticatedClient("spv-jrf-2", "SupervisorPurchasing", "JRF");
        (await spv2.PostAsync($"/api/v1/prs/{pr.Id}/approve", null)).EnsureSuccessStatusCode();

        HttpClient spv3 = CreateAuthenticatedClient("spv-jrf-3", "SupervisorPurchasing", "JRF");
        Assert.Equal(HttpStatusCode.Forbidden, (await spv3.PostAsync($"/api/v1/prs/{pr.Id}/approve", null)).StatusCode);

        HttpClient mgr = CreateAuthenticatedClient("mgr-jrf-1", "ManajerPurchasing", "JRF");
        HttpResponseMessage finalRes = await mgr.PostAsync($"/api/v1/prs/{pr.Id}/approve", null);
        finalRes.EnsureSuccessStatusCode();
        Assert.Equal("Approved", (await finalRes.Content.ReadFromJsonAsync<PurchaseRequisition>())!.Status);

        Assert.Equal(HttpStatusCode.NotFound, (await spv1.GetAsync("/api/v1/pos/PO-ROTAN-001")).StatusCode);
    }
}
