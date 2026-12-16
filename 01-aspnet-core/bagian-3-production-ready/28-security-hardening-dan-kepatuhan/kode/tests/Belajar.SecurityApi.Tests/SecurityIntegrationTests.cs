using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.SecurityApi.Tests;

public sealed class SecurityIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public SecurityIntegrationTests(WebApplicationFactory<Program> factory) => _factory = factory;

    [Fact]
    public async Task EnkripsiNonceUnikBlindIndexAuditDiffDanRateLimit429()
    {
        var svc = _factory.Services.GetRequiredService<SecurityHardeningService>();
        string c1 = svc.EncryptAesGcm("081234567890");
        string c2 = svc.EncryptAesGcm("081234567890");
        Assert.NotEqual(c1, c2);
        Assert.Equal("081234567890", svc.DecryptAesGcm(c1));

        HttpClient client = _factory.CreateClient();

        for (int i = 0; i < 3; i++)
        {
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/contacts")
            {
                Content = JsonContent.Create(new { picName = "Pak Hendra", phone = "081234567890" })
            };
            req.Headers.Add("X-Actor-Sub", "rate-actor-1");
            HttpResponseMessage res = await client.SendAsync(req);
            res.EnsureSuccessStatusCode();
        }

        var blocked = new HttpRequestMessage(HttpMethod.Post, "/api/v1/contacts")
        {
            Content = JsonContent.Create(new { picName = "Pak Hendra", phone = "081234567890" })
        };
        blocked.Headers.Add("X-Actor-Sub", "rate-actor-1");
        HttpResponseMessage res429 = await client.SendAsync(blocked);
        Assert.Equal(HttpStatusCode.TooManyRequests, res429.StatusCode);
        Assert.True(res429.Headers.Contains("Retry-After"));

        HttpResponseMessage search = await client.GetAsync("/api/v1/contacts/search?phone=081234567890");
        search.EnsureSuccessStatusCode();
        string searchJson = await search.Content.ReadAsStringAsync();
        Assert.Contains("0812****7890", searchJson);
        Assert.DoesNotContain("081234567890", searchJson);

        await client.PutAsJsonAsync("/api/v1/customers/CUST-01/credit-limit", new { newLimit = 75_000_000m });
        List<AuditRecord> audits = (await client.GetFromJsonAsync<List<AuditRecord>>("/api/v1/audit"))!;
        Assert.Contains(audits, a => a.EntityId == "CUST-01" && a.BeforeVal == "50000000" && a.AfterVal == "75000000");
    }
}
