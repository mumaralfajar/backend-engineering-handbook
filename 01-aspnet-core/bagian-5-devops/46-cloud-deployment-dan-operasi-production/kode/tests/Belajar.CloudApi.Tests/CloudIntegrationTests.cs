using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.CloudApi.Tests;

public sealed class CloudIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ExpandContractBicepManagedIdentityFlagDanPitrBerjalan()
    {
        using var client = factory.CreateClient();

        var safeSql = await client.PostAsJsonAsync("/api/v1/cloud/migrations/check", new { sql = "ALTER TABLE customers ADD street NVARCHAR(200) NULL;" });
        using var safeDoc = JsonDocument.Parse(await safeSql.Content.ReadAsStringAsync());
        Assert.True(safeDoc.RootElement.GetProperty("safe").GetBoolean());

        var dropSql = await client.PostAsJsonAsync("/api/v1/cloud/migrations/check", new { sql = "ALTER TABLE customers DROP COLUMN address;" });
        using var dropDoc = JsonDocument.Parse(await dropSql.Content.ReadAsStringAsync());
        Assert.False(dropDoc.RootElement.GetProperty("safe").GetBoolean());

        var pitr = await client.GetAsync("/api/v1/cloud/dr/verify-pitr?rpoMinutes=10&rtoMinutes=40");
        using var pitrDoc = JsonDocument.Parse(await pitr.Content.ReadAsStringAsync());
        Assert.True(pitrDoc.RootElement.GetProperty("compliantWithNfr12").GetBoolean());

        var bicepRes = await client.PostAsJsonAsync("/api/v1/cloud/bicep/validate", new { bicepContent = "identity: { type: 'SystemAssigned' }" });
        Assert.Equal(HttpStatusCode.OK, bicepRes.StatusCode);
        using var bicepDoc = JsonDocument.Parse(await bicepRes.Content.ReadAsStringAsync());
        Assert.True(bicepDoc.RootElement.GetProperty("valid").GetBoolean());
    }
}
