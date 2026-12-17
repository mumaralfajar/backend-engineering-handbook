using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CicdApi.Tests;

public sealed class CicdIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task GerbangCicdMeluluskanDanMenolakSesuaiKebijakan()
    {
        using var client = factory.CreateClient();

        var okRes = await client.PostAsJsonAsync("/api/v1/cicd/evaluate", new
        {
            domainCoveragePct = 84.0,
            highOrCriticalVulns = 0,
            hasWaiver = false,
            hasSbom = true,
            cosignSigned = true,
            imageRef = "ghcr.io/karyalogam/minierp@sha256:abc123"
        });
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        using var okDoc = JsonDocument.Parse(await okRes.Content.ReadAsStringAsync());
        Assert.True(okDoc.RootElement.GetProperty("passed").GetBoolean());

        var failRes = await client.PostAsJsonAsync("/api/v1/cicd/evaluate", new
        {
            domainCoveragePct = 70.0,
            highOrCriticalVulns = 2,
            hasWaiver = false,
            hasSbom = false,
            cosignSigned = false,
            imageRef = "ghcr.io/karyalogam/minierp:latest"
        });
        using var failDoc = JsonDocument.Parse(await failRes.Content.ReadAsStringAsync());
        Assert.False(failDoc.RootElement.GetProperty("passed").GetBoolean());
        Assert.Equal(5, failDoc.RootElement.GetProperty("reasons").GetArrayLength());
    }
}
