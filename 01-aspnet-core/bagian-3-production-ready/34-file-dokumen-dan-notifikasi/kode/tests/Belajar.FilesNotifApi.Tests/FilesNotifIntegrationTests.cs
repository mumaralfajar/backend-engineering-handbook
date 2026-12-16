using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Belajar.FilesNotifApi.Tests;

public sealed class FilesNotifIntegrationTests
{
    private sealed class MutableTime(DateTimeOffset init) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = init;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task MagicByteSasUrl15MenitEmailPoDanBulkImport1000ItemAtomik()
    {
        var clock = new MutableTime(new DateTimeOffset(2026, 6, 30, 8, 0, 0, TimeSpan.Zero));
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.ConfigureServices(s =>
            {
                s.RemoveAll<TimeProvider>();
                s.AddSingleton<TimeProvider>(clock);
            }));

        var svc = factory.Services.GetRequiredService<ErpDocumentsService>();
        HttpClient client = factory.CreateClient();

        HttpResponseMessage badUpload = await client.PostAsync("/api/v1/invoices/upload?invoiceNo=INV-1",
            new ByteArrayContent(Encoding.UTF8.GetBytes("<html>fake</html>")));
        Assert.Equal(HttpStatusCode.BadRequest, badUpload.StatusCode);

        HttpResponseMessage okUpload = await client.PostAsync("/api/v1/invoices/upload?invoiceNo=INV-1",
            new ByteArrayContent(Encoding.UTF8.GetBytes("%PDF-1.4\n% Invoice JRF\n%%EOF\n")));
        okUpload.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await okUpload.Content.ReadAsStringAsync());
        string url = doc.RootElement.GetProperty("signedUrl").GetString()!;

        (await client.GetAsync(url)).EnsureSuccessStatusCode();
        clock.Now = clock.Now.AddMinutes(16);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);

        await client.PostAsync("/api/v1/purchase-orders/PO-JRF-1/send-pdf?supplierEmail=jati@contoh.id", null);
        await client.PostAsync("/api/v1/purchase-orders/PO-JRF-1/send-pdf?supplierEmail=jati@contoh.id", null);
        Assert.Equal(1, svc.EmailOutboxCount);

        var badRows = Enumerable.Range(1, 1000)
            .Select(i => new BulkItemRow(i, $"ITM-{i:D4}", $"Item {i}", i == 750 ? -100m : 50_000m))
            .ToList();
        HttpResponseMessage badImport = await client.PostAsJsonAsync("/api/v1/items/bulk-import", badRows);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, badImport.StatusCode);
        Assert.Equal(0, svc.ImportedItemCount);

        var goodRows = Enumerable.Range(1, 1000)
            .Select(i => new BulkItemRow(i, $"ITM-{i:D4}", $"Item {i}", 50_000m))
            .ToList();
        HttpResponseMessage okImport = await client.PostAsJsonAsync("/api/v1/items/bulk-import", goodRows);
        okImport.EnsureSuccessStatusCode();
        Assert.Equal(1000, svc.ImportedItemCount);
    }
}
