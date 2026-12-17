using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.IndoApi.Tests;

public sealed class IndoIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public IndoIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task CoretaxRejectsInvalidNitkuAndAcceptsResubmitWithNewSubmissionId()
    {
        var invalidRes = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-01",
            submissionId = "SUB-1",
            npwp16 = "1234567890123456",
            nitku22 = "123",
            dppIdr = 1_000_000m,
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalidRes.StatusCode);

        var okRes = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-01",
            submissionId = "SUB-2",
            npwp16 = "1234567890123456",
            nitku22 = "1234567890123456789012",
            dppIdr = 1_000_000m,
        });
        Assert.Equal(HttpStatusCode.Accepted, okRes.StatusCode);
        var json = await okRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("04", json.GetProperty("taxCode").GetString());
    }

    [Fact]
    public async Task SatusehatFhirAndHostToHostBatchWork()
    {
        var fhirRes = await _client.PostAsJsonAsync("/api/indo/satusehat/encounter", new
        {
            patientNik = "3273010101900001",
            patientName = "Budi Santoso",
            orgId = "ORG-JATI-01",
        });
        Assert.Equal(HttpStatusCode.OK, fhirRes.StatusCode);

        var h2hRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", new
        {
            batchId = "BATCH-01",
            lines = new[]
            {
                new { supplierCode = "SUP-1", bankAccount = "123456", amountIdr = 500_000m },
            },
        });
        Assert.Equal(HttpStatusCode.OK, h2hRes.StatusCode);
        var body = await h2hRes.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(64, body.GetProperty("sha256").GetString()!.Length);
    }
}
