using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace Belajar.SecurityApi.Tests;

public sealed class SecurityTestFactory : WebApplicationFactory<Program>
{
    public const string TestSigningKey = "test-only-security-jwt-key-32byt!";
    private static readonly string TestAesKeyBase64 = Convert.ToBase64String(Encoding.UTF8.GetBytes("test-only-aes256-key-32-bytes!!1"));
    private static readonly string TestHmacKeyBase64 = Convert.ToBase64String(Encoding.UTF8.GetBytes("test-only-hmac256-key-32bytes!!2"));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Auth:SigningKey"] = TestSigningKey,
                ["Auth:Issuer"] = "erp-security-local",
                ["Auth:Audience"] = "erp-api",
                ["Security:AesKeyBase64"] = TestAesKeyBase64,
                ["Security:HmacKeyBase64"] = TestHmacKeyBase64,
            });
        });
    }

    public static string IssueToken(string sub, string role = "Finance")
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(TestSigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: "erp-security-local",
            audience: "erp-api",
            claims: [new Claim("sub", sub), new Claim("role", role)],
            expires: DateTime.UtcNow.AddMinutes(15),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public sealed class SecurityIntegrationTests : IClassFixture<SecurityTestFactory>
{
    private readonly SecurityTestFactory _factory;

    public SecurityIntegrationTests(SecurityTestFactory factory) => _factory = factory;

    private HttpClient CreateAuthenticatedClient(string sub)
    {
        HttpClient client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", SecurityTestFactory.IssueToken(sub));
        return client;
    }

    [Fact]
    public async Task EnkripsiNonceUnikBlindIndexAuditDiffDanRateLimit429()
    {
        var svc = _factory.Services.GetRequiredService<SecurityHardeningService>();
        string c1 = svc.EncryptAesGcm("081234567890");
        string c2 = svc.EncryptAesGcm("081234567890");
        Assert.NotEqual(c1, c2);
        Assert.Equal("081234567890", svc.DecryptAesGcm(c1));

        // Request tanpa JWT harus ditolak 401
        HttpClient anon = _factory.CreateClient();
        HttpResponseMessage unauth = await anon.PostAsJsonAsync("/api/v1/contacts", new { picName = "Anon", phone = "081234567890" });
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        HttpClient client = CreateAuthenticatedClient("rate-actor-1");

        for (int i = 0; i < 3; i++)
        {
            HttpResponseMessage res = await client.PostAsJsonAsync("/api/v1/contacts", new { picName = "Pak Hendra", phone = "081234567890" });
            res.EnsureSuccessStatusCode();
            string createdJson = await res.Content.ReadAsStringAsync();
            Assert.DoesNotContain("blindIndex", createdJson, StringComparison.OrdinalIgnoreCase);
        }

        // Memalsukan header X-Actor-Sub tidak boleh membypass rate limit aktor pada JWT
        var spoofed = new HttpRequestMessage(HttpMethod.Post, "/api/v1/contacts")
        {
            Content = JsonContent.Create(new { picName = "Pak Hendra", phone = "081234567890" })
        };
        spoofed.Headers.Add("X-Actor-Sub", "aktor-palsu-lain");
        HttpResponseMessage res429 = await client.SendAsync(spoofed);
        Assert.Equal(HttpStatusCode.TooManyRequests, res429.StatusCode);
        Assert.True(res429.Headers.Contains("Retry-After"));

        HttpResponseMessage search = await client.PostAsJsonAsync("/api/v1/contacts/search", new { phone = "081234567890" });
        search.EnsureSuccessStatusCode();
        string searchJson = await search.Content.ReadAsStringAsync();
        Assert.Contains("0812****7890", searchJson);
        Assert.DoesNotContain("081234567890", searchJson);

        await client.PutAsJsonAsync("/api/v1/customers/CUST-01/credit-limit", new { newLimit = 75_000_000m });
        List<AuditRecord> audits = (await client.GetFromJsonAsync<List<AuditRecord>>("/api/v1/audit"))!;
        Assert.Contains(audits, a => a.ActorSub == "rate-actor-1" && a.EntityId == "CUST-01" && a.BeforeVal == "50000000" && a.AfterVal == "75000000");
    }
}
