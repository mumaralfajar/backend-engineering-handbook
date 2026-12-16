using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.MessagingApi.Tests;

public sealed class MessagingIntegrationTests
{
    [Fact]
    public async Task BrokerMatiSaatGrPulihMembuatSatuJurnalDanPoisonMasukDlq()
    {
        await using var factory = new WebApplicationFactory<Program>();
        var svc = factory.Services.GetRequiredService<ErpOutboxBrokerService>();
        HttpClient client = factory.CreateClient();

        await client.PostAsync("/api/v1/broker/status?online=false", null);
        await client.PostAsJsonAsync("/api/v1/gr/post-outbox",
            new { eventId = "ev-gr-001", grNumber = "GR/JRF/2026/06/00001", value = 43_000_000m });
        Assert.Equal(0, svc.JournalCount);

        await client.PostAsync("/api/v1/broker/status?online=true", null);
        await client.PostAsync("/api/v1/outbox/dispatch?duplicate=true", null);
        Assert.Equal(1, svc.JournalCount);

        svc.MarkPoison("ev-gr-poison");
        await client.PostAsJsonAsync("/api/v1/gr/post-outbox",
            new { eventId = "ev-gr-poison", grNumber = "GR/JRF/2026/06/00002", value = 10_000m });
        Assert.Equal(1, svc.DlqCount);
        Assert.Equal(1, svc.JournalCount);
    }
}
