// File: tests/Belajar.PipelineApi.Tests/CorsTests.cs
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Xunit;

namespace Belajar.PipelineApi.Tests;

public sealed class CorsTests
{
    private const string AllowedOrigin = "https://erp.jatirekaan.test";
    private const string Url = "/api/v1/purchase-requests";

    private static HttpRequestMessage Preflight(
        string origin,
        string method = "POST",
        string headers = "content-type,x-demo-user,x-correlation-id")
    {
        var message = new HttpRequestMessage(HttpMethod.Options, Url);
        message.Headers.Add("Origin", origin);
        message.Headers.Add("Access-Control-Request-Method", method);
        message.Headers.Add("Access-Control-Request-Headers", headers);
        return message;
    }

    [Fact]
    public async Task Preflight_OriginTerdaftarMendapatIzin()
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().SendAsync(Preflight(AllowedOrigin));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            AllowedOrigin,
            Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        var headers = Values(response, "Access-Control-Allow-Headers");
        Assert.Contains("Content-Type", headers);
        Assert.Contains("X-Demo-User", headers);
        Assert.Contains("X-Correlation-Id", headers);
        Assert.Contains("POST", Values(response, "Access-Control-Allow-Methods"));
    }

    [Fact]
    public async Task Preflight_MethodDanHeaderDiLuarDaftarTidakDiizinkan()
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().SendAsync(
            Preflight(AllowedOrigin, "DELETE", "x-lain"));

        Assert.DoesNotContain("DELETE", Values(response, "Access-Control-Allow-Methods"));
        Assert.DoesNotContain("x-lain", Values(response, "Access-Control-Allow-Headers"));
    }

    // Nilai header bisa dikirim sebagai satu string berpemisah koma.
    private static HashSet<string> Values(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out var values)
            ? values.SelectMany(v => v.Split(',', StringSplitOptions.TrimEntries))
                .ToHashSet(StringComparer.OrdinalIgnoreCase)
            : new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    [Fact]
    public async Task Preflight_OriginAsingTetap204TanpaHeaderIzin()
    {
        using var factory = new ApiFactory();

        var response = await factory.CreateClient().SendAsync(
            Preflight("https://jahat.example.com"));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task CorsBukanOtorisasi_RequestDariOriginAsingTetapDieksekusiServer()
    {
        using var factory = new ApiFactory();
        var message = new HttpRequestMessage(HttpMethod.Post, Url)
        {
            Content = JsonContent.Create(
                new { supplierCode = "SUP-002", totalAmountIdr = 750_000m })
        };
        message.Headers.Add("Origin", "https://jahat.example.com");
        message.Headers.Add("X-Demo-User", "budi.santoso");

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode); // data sudah tersimpan
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task HeaderCorrelationId_DieksposKeBrowser()
    {
        using var factory = new ApiFactory();
        var message = new HttpRequestMessage(HttpMethod.Get, "/health");
        message.Headers.Add("Origin", AllowedOrigin);

        var response = await factory.CreateClient().SendAsync(message);

        Assert.Contains(
            "X-Correlation-Id", response.Headers.GetValues("Access-Control-Expose-Headers"));
    }

    [Fact]
    public void AnyOriginBersamaCredentials_DitolakSaatPolicyDibangun()
    {
        var builder = new CorsPolicyBuilder().AllowAnyOrigin().AllowCredentials();

        Assert.Throws<InvalidOperationException>(() => builder.Build());
    }
}
