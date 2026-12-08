using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Latihan1.Tests;

public sealed class QcValidationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public QcValidationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AddValidation_MenolakSampleMelebihiLotDanMenerimaInputValid()
    {
        var invalid = await _client.PostAsJsonAsync("/qc-lots", new
        {
            lotCode = "QC-1001",
            lotSize = 20,
            sampleCount = 25
        });

        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.Equal("application/problem+json", invalid.Content.Headers.ContentType?.MediaType);

        using var doc = JsonDocument.Parse(await invalid.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.TryGetProperty("errors", out _));

        var valid = await _client.PostAsJsonAsync("/qc-lots", new
        {
            lotCode = "QC-1001",
            lotSize = 200,
            sampleCount = 15
        });
        Assert.Equal(HttpStatusCode.Created, valid.StatusCode);
    }
}
