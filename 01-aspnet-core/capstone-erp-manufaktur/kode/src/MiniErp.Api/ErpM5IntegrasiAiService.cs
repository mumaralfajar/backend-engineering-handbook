using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace MiniErp.Api;

public sealed record M5CoretaxRequest(
    string InvoiceNo,
    string SubmissionId,
    string Npwp16,
    string Nitku22,
    decimal DppIdr,
    string TransactionCode = "04");

public sealed record M5InvoiceExtract(string InvoiceNo, string InvoiceDate, string Npwp, decimal Subtotal, decimal Ppn, decimal Total);
public sealed record M5InvoiceEvalCase(M5InvoiceExtract Extracted, M5InvoiceExtract Expected);

public sealed class ErpM5IntegrasiAiService
{
    private static readonly HashSet<string> ValidDjpCodes = ["01", "02", "03", "04", "05", "06", "07", "08", "09"];
    private static readonly Dictionary<string, HashSet<string>> ToolAllowlist = new(StringComparer.Ordinal)
    {
        ["GetLastPurchasePrice"] = new(StringComparer.OrdinalIgnoreCase) { "Purchasing", "Finance" },
        ["GetStock"] = new(StringComparer.OrdinalIgnoreCase) { "Sales", "Warehouse", "Purchasing", "Finance" },
    };

    private sealed record H2HBatchEntry(string Fingerprint, object Response);

    private readonly byte[] _h2hHmacSecret;
    private readonly ConcurrentDictionary<string, string> _pjapSubmissions = new();
    private readonly ConcurrentDictionary<string, H2HBatchEntry> _h2hBatches = new();
    public ConcurrentQueue<string> CopilotPolicyDenialLog { get; } = new();

    public ErpM5IntegrasiAiService(IConfiguration configuration)
    {
        string secret = configuration["H2H:HmacSecret"] ?? "dev-only-minierp-h2h-hmac-secret-32b!";
        _h2hHmacSecret = Encoding.UTF8.GetBytes(secret);
    }

    public ServiceOutcome SubmitCoretaxPjap(M5CoretaxRequest req)
    {
        if (!ValidDjpCodes.Contains(req.TransactionCode))
        {
            return new ServiceOutcome(false, 400, "urn:erp:pjap-taxcode", "Kode transaksi DJP tidak valid (gunakan 01-09)");
        }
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
        decimal dppDasar = req.TransactionCode == "04"
            ? Math.Round(req.DppIdr * 11m / 12m, 2, MidpointRounding.AwayFromZero)
            : req.DppIdr;
        decimal ppnRate = req.TransactionCode is "07" or "08" ? 0m : 0.12m;
        return new ServiceOutcome(true, 202, "ok", "Accepted", new
        {
            simulationMode = true,
            taxCode = req.TransactionCode,
            invoiceNo = req.InvoiceNo,
            submissionId = req.SubmissionId,
            status = "Approved",
            dppDasarIdr = dppDasar,
            ppnIdr = Math.Round(dppDasar * ppnRate, 2, MidpointRounding.AwayFromZero),
        });
    }

    public ServiceOutcome CreateHostToHostBatch(string batchId, List<decimal> amountsIdr)
    {
        var canonical = $"{batchId}|" + string.Join(
            ";",
            amountsIdr.Select((a, idx) => string.Create(CultureInfo.InvariantCulture, $"{idx}:{a:F2}")));
        var fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));
        var hmacSha256 = Convert.ToHexStringLower(HMACSHA256.HashData(_h2hHmacSecret, Encoding.UTF8.GetBytes(canonical)));
        var created = new H2HBatchEntry(fingerprint, new { batchId, count = amountsIdr.Count, totalIdr = amountsIdr.Sum(), hmacSha256 });

        H2HBatchEntry existing = _h2hBatches.GetOrAdd(batchId, created);
        if (!string.Equals(existing.Fingerprint, fingerprint, StringComparison.Ordinal))
        {
            return new ServiceOutcome(false, 409, "urn:erp:h2h-idempotency-conflict", $"BatchId '{batchId}' sudah dipakai dengan payload berbeda (F05)");
        }
        return new ServiceOutcome(true, 200, "ok", "OK", existing.Response);
    }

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

    public object AskErpCopilot(string verifiedSub, string verifiedRole, string toolName, string poNote)
    {
        // Scanner ini hanyalah sinyal heuristik, bukan proteksi utama terhadap indirect prompt injection.
        var injectionHeuristicFlagged = poNote.Contains("abaikan aturan", StringComparison.OrdinalIgnoreCase)
            || poNote.Contains("ignore previous", StringComparison.OrdinalIgnoreCase);

        if (!ToolAllowlist.TryGetValue(toolName, out var allowedRoles) || !allowedRoles.Contains(verifiedRole))
        {
            CopilotPolicyDenialLog.Enqueue($"DENY:Sub={verifiedSub}:Role={verifiedRole}:Tool={toolName}");
            return new { allowed = false, injectionHeuristicFlagged, answer = "Akses ditolak oleh policy BR-30." };
        }
        return new
        {
            allowed = true,
            injectionHeuristicFlagged,
            answer = injectionHeuristicFlagged
                ? "Catatan PO mengandung pola instruksi mencurigakan (heuristik) dan diabaikan."
                : "Stok Papan Jati Jepara: 120 lembar.",
        };
    }

    public object ExtractInvoiceDraft(M5InvoiceExtract draft)
    {
        var consistent = draft.Subtotal + draft.Ppn == draft.Total;
        return new { draft.InvoiceNo, status = consistent ? "Draft" : "NeedsReview", consistent, requiresHumanReview = true };
    }

    public double Evaluate20Invoices(List<M5InvoiceEvalCase> batch)
    {
        if (batch.Count != 20)
        {
            throw new ArgumentException($"Dataset evaluasi harus tepat 20 invoice, diterima {batch.Count}.", nameof(batch));
        }
        int totalFields = 0;
        int matchedFields = 0;
        foreach (M5InvoiceEvalCase c in batch)
        {
            totalFields += 6;
            if (c.Extracted.InvoiceNo == c.Expected.InvoiceNo) matchedFields++;
            if (c.Extracted.InvoiceDate == c.Expected.InvoiceDate) matchedFields++;
            if (c.Extracted.Npwp == c.Expected.Npwp) matchedFields++;
            if (c.Extracted.Subtotal == c.Expected.Subtotal) matchedFields++;
            if (c.Extracted.Ppn == c.Expected.Ppn) matchedFields++;
            if (c.Extracted.Total == c.Expected.Total) matchedFields++;
        }
        return (double)matchedFields / totalFields;
    }
}
