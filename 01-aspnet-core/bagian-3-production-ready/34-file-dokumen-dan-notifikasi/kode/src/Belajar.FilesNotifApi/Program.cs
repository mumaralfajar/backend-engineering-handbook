using Belajar.FilesNotifApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpDocumentsService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/invoices/upload", async (string invoiceNo, HttpRequest req, ErpDocumentsService svc) =>
{
    using var ms = new MemoryStream();
    await req.Body.CopyToAsync(ms);
    try
    {
        return Results.Ok(new { signedUrl = svc.UploadInvoicePdf(invoiceNo, ms.ToArray()) });
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 400);
    }
});

app.MapPost("/api/v1/purchase-orders/{poNo}/send-pdf", (string poNo, string supplierEmail, ErpDocumentsService svc) =>
    Results.Ok(new { signedUrl = svc.GenerateAndSendPoPdf(poNo, supplierEmail), emailOutboxCount = svc.EmailOutboxCount }));

app.MapGet("/api/v1/blobs/download", (string key, long exp, string sig, ErpDocumentsService svc) =>
{
    try
    {
        return Results.Bytes(svc.DownloadSignedBlob(key, exp, sig), "application/pdf");
    }
    catch (UnauthorizedAccessException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: 403);
    }
});

app.MapPost("/api/v1/items/bulk-import", (List<BulkItemRow> rows, ErpDocumentsService svc) =>
{
    BulkImportResult result = svc.ImportItemsAtomic(rows);
    return result.Saved ? Results.Ok(result) : Results.UnprocessableEntity(result);
});

app.Run();

public partial class Program;
