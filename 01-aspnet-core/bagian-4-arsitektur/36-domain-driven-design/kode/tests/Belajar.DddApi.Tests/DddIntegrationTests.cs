using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.DddApi.Tests;

public sealed class DddIntegrationTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void ValueObjectDanAggregateMenolakPelanggaranInvariant()
    {
        var npwp = new Npwp("01.234.567.8-901.0001");
        Assert.Equal("0123456789010001", npwp.Digits);

        Assert.Throws<DomainInvariantException>(() => new Npwp("12345"));
        Assert.Throws<DomainInvariantException>(() => new Money(-100m));

        var po = new PurchaseOrderAggregate("PO-001", npwp);
        Assert.Throws<DomainInvariantException>(() => po.Approve());
    }

    [Fact]
    public async Task EndpointReserveDanApprovePoMenegakkanInvariant()
    {
        using var client = factory.CreateClient();

        var okReserve = await client.PostAsJsonAsync("/api/v1/ddd/stock/RM-STL-01/reserve", new { quantity = 40m });
        Assert.Equal(HttpStatusCode.OK, okReserve.StatusCode);

        var failReserve = await client.PostAsJsonAsync("/api/v1/ddd/stock/RM-STL-01/reserve", new { quantity = 80m });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, failReserve.StatusCode);

        var emptyPo = await client.PostAsJsonAsync("/api/v1/ddd/po/approve", new
        {
            poNumber = "PO-2026-01",
            supplierNpwp = "0123456789012345",
            lines = Array.Empty<object>()
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, emptyPo.StatusCode);
    }
}
