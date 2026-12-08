using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan4.Tests;

public sealed class OpenApiScalarTests : IClassFixture<OpenApiScalarTests.DevFactory>
{
    public sealed class DevFactory : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");
        }
    }

    private readonly HttpClient _client;

    public OpenApiScalarTests(DevFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task OpenApiJsonDanScalarUi_MengandungOperasiCreateNote()
    {
        var json = await _client.GetStringAsync("/openapi/v1.json");
        Assert.Contains("Furnitama Inspection OpenAPI", json);
        Assert.Contains("CreateInspectionNote", json);

        var scalar = await _client.GetAsync("/scalar/v1");
        Assert.Equal(HttpStatusCode.OK, scalar.StatusCode);
    }
}
