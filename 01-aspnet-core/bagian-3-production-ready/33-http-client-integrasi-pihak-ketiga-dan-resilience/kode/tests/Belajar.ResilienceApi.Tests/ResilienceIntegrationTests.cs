using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.ResilienceApi.Tests;

public sealed class ResilienceIntegrationTests
{
    [Fact]
    public async Task RetryCircuitBreakerDanWebhookHmacDeduplikasiBerjalanBenar()
    {
        await using var factory = new WebApplicationFactory<Program>();
        var svc = factory.Services.GetRequiredService<CourierIntegrationService>();
        HttpClient client = factory.CreateClient();

        HttpResponseMessage retryOk = await client.PostAsJsonAsync("/api/v1/courier/dispatch",
            new { deliveryOrderNo = "DO/JRF/001", transientFailures = 2, alwaysFail = false });
        retryOk.EnsureSuccessStatusCode();
        DispatchResult ok = (await retryOk.Content.ReadFromJsonAsync<DispatchResult>())!;
        Assert.Equal("DISPATCHED", ok.Status);
        Assert.Equal(3, ok.AttemptsUsed);

        for (int i = 0; i < 4; i++)
        {
            await client.PostAsJsonAsync("/api/v1/courier/dispatch",
                new { deliveryOrderNo = $"DO/FAIL/{i}", transientFailures = 0, alwaysFail = true });
        }

        HttpResponseMessage openRes = await client.PostAsJsonAsync("/api/v1/courier/dispatch",
            new { deliveryOrderNo = "DO/BLOCKED", transientFailures = 0, alwaysFail = false });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, openRes.StatusCode);

        string json = """{"eventId":"wh-001","deliveryOrderNo":"DO/JRF/001","status":"DELIVERED"}""";
        string sig = svc.SignForTest(json);

        var badReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/courier/webhook")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };
        badReq.Headers.Add("X-Signature", "wrong-signature");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(badReq)).StatusCode);

        for (int i = 0; i < 2; i++)
        {
            var goodReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/courier/webhook")
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            };
            goodReq.Headers.Add("X-Signature", sig);
            (await client.SendAsync(goodReq)).EnsureSuccessStatusCode();
        }

        Assert.Equal(1, svc.WebhookProcessCount);
        Assert.Equal("DELIVERED", svc.GetDoStatus("DO/JRF/001"));
    }
}
