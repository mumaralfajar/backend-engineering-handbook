using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan4.Tests;

public sealed class VersioningTests
{
    [Fact]
    public async Task UrlSegmentDanHeaderVersioning_MengiklankanSupportedDanDeprecatedHeaders()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var urlV1 = await client.GetAsync("/api/v1/orders");
        Assert.Equal(HttpStatusCode.OK, urlV1.StatusCode);
        Assert.True(urlV1.Headers.TryGetValues("api-deprecated-versions", out var depHeaders));
        Assert.Contains("1.0", string.Join(",", depHeaders));

        var missingHeaderRes = await client.GetAsync("/api/orders");
        Assert.Equal(HttpStatusCode.BadRequest, missingHeaderRes.StatusCode);

        using var hdrReq = new HttpRequestMessage(HttpMethod.Get, "/api/orders");
        hdrReq.Headers.Add("X-Api-Version", "2.0");
        var hdrV2 = await client.SendAsync(hdrReq);
        Assert.Equal(HttpStatusCode.OK, hdrV2.StatusCode);

        using var doc = await hdrV2.Content.ReadFromJsonAsync<JsonDocument>();
        Assert.Equal("2.0", doc!.RootElement.GetProperty("version").GetString());
        Assert.Equal("IDR", doc.RootElement.GetProperty("pricing").GetProperty("currency").GetString());
    }
}
