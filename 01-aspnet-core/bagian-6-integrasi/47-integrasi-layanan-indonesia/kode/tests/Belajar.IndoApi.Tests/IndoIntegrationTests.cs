using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.IndoApi.Tests;

public sealed class IndoTestFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["H2H:HmacSecret"] = "test-only-h2h-shared-secret-32b!",
            });
        });
    }
}

public sealed class IndoIntegrationTests : IClassFixture<IndoTestFactory>
{
    private readonly HttpClient _client;
    private readonly IndoTestFactory _factory;

    public IndoIntegrationTests(IndoTestFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task CoretaxMemvalidasiKodeTransaksiNitkuDanResubmit()
    {
        var badCodeRes = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-00",
            submissionId = "SUB-0",
            npwp16 = "1234567890123456",
            nitku22 = "1234567890123456789012",
            dppIdr = 1_200_000m,
            transactionCode = "99",
        });
        Assert.Equal(HttpStatusCode.BadRequest, badCodeRes.StatusCode);

        var invalidRes = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-01",
            submissionId = "SUB-1",
            npwp16 = "1234567890123456",
            nitku22 = "123",
            dppIdr = 1_200_000m,
            transactionCode = "04",
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalidRes.StatusCode);

        var ok04 = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-01",
            submissionId = "SUB-2",
            npwp16 = "1234567890123456",
            nitku22 = "1234567890123456789012",
            dppIdr = 1_200_000m,
            transactionCode = "04",
        });
        Assert.Equal(HttpStatusCode.Accepted, ok04.StatusCode);
        var json04 = await ok04.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("04", json04.GetProperty("taxCode").GetString());
        Assert.Equal(1_100_000m, json04.GetProperty("dppDasarIdr").GetDecimal());
        Assert.Equal(132_000m, json04.GetProperty("ppnIdr").GetDecimal());

        var ok01 = await _client.PostAsJsonAsync("/api/indo/coretax/submit", new
        {
            invoiceNo = "INV-02",
            submissionId = "SUB-3",
            npwp16 = "1234567890123456",
            nitku22 = "1234567890123456789012",
            dppIdr = 1_000_000m,
            transactionCode = "01",
        });
        Assert.Equal(HttpStatusCode.Accepted, ok01.StatusCode);
        var json01 = await ok01.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("01", json01.GetProperty("taxCode").GetString());
        Assert.Equal(120_000m, json01.GetProperty("ppnIdr").GetDecimal());
    }

    [Fact]
    public async Task SatusehatMemakaiLogicalIdDanH2hMenegakkanHmacSertaIdempotency409()
    {
        const string nik = "3273010101900001";
        var fhirRes = await _client.PostAsJsonAsync("/api/indo/satusehat/encounter", new
        {
            patientNik = nik,
            patientName = "Budi Santoso",
            orgId = "ORG-JATI-01",
        });
        Assert.Equal(HttpStatusCode.OK, fhirRes.StatusCode);
        var fhirJson = await fhirRes.Content.ReadFromJsonAsync<JsonElement>();
        string patientId = fhirJson.GetProperty("patient").GetProperty("id").GetString()!;
        string encounterRef = fhirJson.GetProperty("encounter").GetProperty("subject").GetProperty("reference").GetString()!;
        Assert.Equal($"Patient/{patientId}", encounterRef);
        Assert.DoesNotContain(nik, encounterRef);

        var req1 = new HostToHostBatchRequest(
            "BATCH-01",
            [new SupplierPaymentLine("SUP-1", "123456", 500_000m)]);
        var h2hRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", req1);
        Assert.Equal(HttpStatusCode.OK, h2hRes.StatusCode);
        var body = await h2hRes.Content.ReadFromJsonAsync<JsonElement>();
        string hmac = body.GetProperty("hmacSha256").GetString()!;
        Assert.Equal(64, hmac.Length);
        Assert.False(body.GetProperty("replayed").GetBoolean());

        // Verifikasi HMAC menolak payload yang dimodifikasi
        var h2hSvc = _factory.Services.GetRequiredService<HostToHostBatchService>();
        Assert.True(h2hSvc.VerifyBatchHmac(req1, hmac));
        var tamperedReq = new HostToHostBatchRequest(
            "BATCH-01",
            [new SupplierPaymentLine("SUP-1", "123456", 999_000m)]);
        Assert.False(h2hSvc.VerifyBatchHmac(tamperedReq, hmac));

        // Replay payload identik -> 200 OK (replayed = true)
        var replayRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", req1);
        Assert.Equal(HttpStatusCode.OK, replayRes.StatusCode);
        Assert.True((await replayRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("replayed").GetBoolean());

        // BatchId sama dengan payload berbeda -> 409 Conflict
        var conflictRes = await _client.PostAsJsonAsync("/api/indo/h2h/batch", tamperedReq);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
    }
}
