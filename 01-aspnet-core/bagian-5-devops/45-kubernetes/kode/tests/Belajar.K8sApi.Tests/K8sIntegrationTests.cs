using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.K8sApi.Tests;

public sealed class K8sIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ValidatorManifestKubernetesMemeriksaProbeLimitsDanRollingUpdate()
    {
        using var client = factory.CreateClient();

        var okRes = await client.PostAsJsonAsync("/api/v1/k8s/validate", new
        {
            livenessPath = "/health/live",
            readinessPath = "/health/ready",
            maxUnavailable = 0,
            hasResourceLimits = true,
            runAsNonRoot = true,
            hpaMinReplicas = 2
        });
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        using var okDoc = JsonDocument.Parse(await okRes.Content.ReadAsStringAsync());
        Assert.True(okDoc.RootElement.GetProperty("valid").GetBoolean());

        var badRes = await client.PostAsJsonAsync("/api/v1/k8s/validate", new
        {
            livenessPath = "/ping",
            readinessPath = "/ping",
            maxUnavailable = 1,
            hasResourceLimits = false,
            runAsNonRoot = false,
            hpaMinReplicas = 1
        });
        using var badDoc = JsonDocument.Parse(await badRes.Content.ReadAsStringAsync());
        Assert.False(badDoc.RootElement.GetProperty("valid").GetBoolean());
        Assert.Equal(5, badDoc.RootElement.GetProperty("errors").GetArrayLength());
    }
}
