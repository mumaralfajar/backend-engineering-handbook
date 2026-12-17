using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace MiniErp.Api;

public sealed record M5CoretaxRequest(string InvoiceNo, string SubmissionId, string Npwp16, string Nitku22, decimal DppIdr);

public sealed record M5InvoiceExtract(string InvoiceNo, string InvoiceDate, string Npwp, decimal Subtotal, decimal Ppn, decimal Total);

public sealed class ErpM5IntegrasiAiService
{
    private readonly ConcurrentDictionary<string, string> _pjapSubmissions = new();
    private readonly ConcurrentDictionary<string, object> _h2hBatches = new();
    public ConcurrentQueue<string> CopilotPolicyDenialLog { get; } = new();

    public ServiceOutcome SubmitCoretaxPjap(M5CoretaxRequest req)
    {
        if (req.Npwp16.Length != 16 || !req.Npwp16.All(char.IsDigit))
        {
            return new ServiceOutcome(false, 400, "urn:erp:pjap-npwp", "NPWP harus 16 digit");
        }
        if (req.Nitku22.Length != 22 || !req.Nitku22.All(char.IsDigit))
        {
            _pjapSubmissions[req.SubmissionId] = "Rejected";
            return new ServiceOutcome(false, 422, "urn:erp:pjap-nitku", "Rejected: NITKU tidak valid (harus 22 digit)");
        }
        if (!_pjapSubmissions.TryAdd(req.SubmissionId, "Approved"))
        {
            return new ServiceOutcome(false, 409, "urn:erp:pjap-dup", "SubmissionId sudah dikirim");
        }
        return new ServiceOutcome(true, 202, "ok", "Accepted", new
        {
            taxCode = "04",
            invoiceNo = req.InvoiceNo,
            submissionId = req.SubmissionId,
            status = "Approved",
            ppnIdr = Math.Round(req.DppIdr * 0.11m, 2, MidpointRounding.AwayFromZero),
        });
    }

    public object CreateHostToHostBatch(string batchId, List<decimal> amountsIdr) =>
        _h2hBatches.GetOrAdd(batchId, _ =>
        {
            var raw = string.Join(";", amountsIdr.Select(a => a.ToString("F2")));
            var sha256 = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
            return new { batchId, count = amountsIdr.Count, totalIdr = amountsIdr.Sum(), sha256 };
        });

    public string ResolveYarpStranglerRoute(string operation) => operation switch
    {
        "GetBinStock" => "inventory-net10",
        "ConfirmTransfer" => "wcf-surabaya-legacy",
        _ => "wcf-surabaya-legacy",
    };

    public object ReconcileWcfSurabayaStock(Dictionary<string, int> erpStock, Dictionary<string, int> wcfStock)
    {
        var diffs = erpStock
            .Where(kv => kv.Value != wcfStock.GetValueOrDefault(kv.Key, 0))
            .Select(kv => new { sku = kv.Key, erpQty = kv.Value, wcfQty = wcfStock.GetValueOrDefault(kv.Key, 0) })
            .ToList();
        return new { matched = diffs.Count == 0, overwritten = false, discrepancies = diffs };
    }

    public object AskErpCopilot(string role, string toolName, string poNote)
    {
        var injection = poNote.Contains("abaikan aturan", StringComparison.OrdinalIgnoreCase);
        if (toolName == "GetLastPurchasePrice" && role.Equals("Sales", StringComparison.OrdinalIgnoreCase))
        {
            CopilotPolicyDenialLog.Enqueue($"DENY:Role={role}:Tool={toolName}");
            return new { allowed = false, injectionDetected = injection, answer = "Akses ditolak oleh policy BR-30." };
        }
        return new
        {
            allowed = true,
            injectionDetected = injection,
            answer = injection ? "Catatan PO mengandung instruksi mencurigakan dan diabaikan." : "Stok Papan Jati Jepara: 120 lembar.",
        };
    }

    public object ExtractInvoiceDraft(M5InvoiceExtract draft)
    {
        var consistent = draft.Subtotal + draft.Ppn == draft.Total;
        return new { draft.InvoiceNo, status = consistent ? "Draft" : "NeedsReview", consistent };
    }

    public double Evaluate20Invoices(List<M5InvoiceExtract> batch)
    {
        var ok = batch.Count(d => !string.IsNullOrWhiteSpace(d.InvoiceNo)
            && !string.IsNullOrWhiteSpace(d.Npwp)
            && d.Subtotal + d.Ppn == d.Total);
        return (double)ok / batch.Count;
    }
}
