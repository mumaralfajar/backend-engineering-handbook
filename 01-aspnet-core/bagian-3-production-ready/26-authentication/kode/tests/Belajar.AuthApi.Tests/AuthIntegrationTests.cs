using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.AuthApi.Tests;

public sealed class AuthIntegrationTests
{
    private sealed class MutableTimeProvider(DateTimeOffset initial) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = initial;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task LoginMeExpiryDanReuseDetectionBerjalanBenar()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        HttpClient client = factory.CreateClient();

        HttpResponseMessage unauth = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        HttpResponseMessage loginRes = await client.PostAsJsonAsync("/api/v1/auth/login",
            new { username = "purchasing.jrf", password = "JrfSandi!2026" });
        loginRes.EnsureSuccessStatusCode();
        TokenPair pair = (await loginRes.Content.ReadFromJsonAsync<TokenPair>())!;

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", pair.AccessToken);
        HttpResponseMessage meOk = await client.GetAsync("/api/v1/auth/me");
        meOk.EnsureSuccessStatusCode();

        clock.Now = clock.Now.AddMinutes(16);
        HttpResponseMessage meExp = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, meExp.StatusCode);

        HttpResponseMessage ref1 = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = pair.RefreshToken });
        ref1.EnsureSuccessStatusCode();
        TokenPair rotated = (await ref1.Content.ReadFromJsonAsync<TokenPair>())!;

        HttpResponseMessage reuse = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = pair.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);

        HttpResponseMessage revokedChild = await client.PostAsJsonAsync("/api/v1/auth/refresh",
            new { refreshToken = rotated.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, revokedChild.StatusCode);
    }
}
