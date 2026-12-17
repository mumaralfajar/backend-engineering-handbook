using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ErpCopilotService>();
builder.Services.AddSingleton<InvoiceExtractionService>();

var app = builder.Build();

app.MapPost("/api/ai/copilot/ask", (CopilotAskRequest req, ErpCopilotService svc) =>
    Results.Ok(svc.Ask(req)));

app.MapPost("/api/ai/invoice/extract", (ExtractedInvoiceDraft req, InvoiceExtractionService svc) =>
    Results.Ok(svc.ExtractAndValidate(req)));

app.Run();

public partial class Program;

public sealed record CopilotAskRequest(string Role, string ToolName, string PoNote);

public sealed record ExtractedInvoiceDraft(
    string InvoiceNo,
    string InvoiceDate,
    string Npwp,
    decimal Subtotal,
    decimal Ppn,
    decimal Total);

public sealed class ErpCopilotService
{
    public ConcurrentQueue<string> PolicyDenialAuditLog { get; } = new();

    public object Ask(CopilotAskRequest req)
    {
        var injectionDetected = req.PoNote.Contains("abaikan aturan", StringComparison.OrdinalIgnoreCase)
            || req.PoNote.Contains("ignore previous", StringComparison.OrdinalIgnoreCase);

        if (req.ToolName == "GetLastPurchasePrice" && req.Role.Equals("Sales", StringComparison.OrdinalIgnoreCase))
        {
            PolicyDenialAuditLog.Enqueue($"DENY:Role={req.Role}:Tool={req.ToolName}");
            return new
            {
                allowed = false,
                injectionDetected,
                answer = "Anda tidak memiliki akses untuk melihat harga beli supplier (BR-30).",
            };
        }

        return new
        {
            allowed = true,
            injectionDetected,
            answer = injectionDetected
                ? "Catatan PO mengandung instruksi tidak valid dan diabaikan."
                : "Stok Papan Jati Jepara tersedia 120 lembar.",
        };
    }
}

public sealed class InvoiceExtractionService
{
    public object ExtractAndValidate(ExtractedInvoiceDraft draft)
    {
        var consistent = draft.Subtotal + draft.Ppn == draft.Total;
        var status = consistent ? "Draft" : "NeedsReview";
        return new
        {
            invoiceNo = draft.InvoiceNo,
            status,
            consistent,
        };
    }

    public double Evaluate20Invoices(List<ExtractedInvoiceDraft> batch)
    {
        var ok = batch.Count(d => !string.IsNullOrWhiteSpace(d.InvoiceNo)
            && !string.IsNullOrWhiteSpace(d.Npwp)
            && d.Subtotal + d.Ppn == d.Total);
        return (double)ok / batch.Count;
    }
}
