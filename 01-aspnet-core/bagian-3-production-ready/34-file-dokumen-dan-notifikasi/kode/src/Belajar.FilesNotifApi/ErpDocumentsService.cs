using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Belajar.FilesNotifApi;

public sealed record BulkItemRow(int RowNumber, string Code, string Name, decimal UnitPrice);
public sealed record BulkRowError(int RowNumber, string Message);
public sealed record BulkImportResult(bool Saved, int SavedCount, List<BulkRowError> Errors);

public sealed class ErpDocumentsService
{
    private readonly TimeProvider _time;
    private readonly ConcurrentDictionary<string, byte[]> _blobs = new();
    private readonly ConcurrentDictionary<string, BulkItemRow> _items = new();
    private readonly ConcurrentDictionary<string, bool> _sentEmails = new();
    private readonly string _sasSecret = "jrf-blob-sas-signing-secret";
    private int _emailOutboxCount;

    public ErpDocumentsService(TimeProvider time) => _time = time;
    public int EmailOutboxCount => Volatile.Read(ref _emailOutboxCount);
    public int ImportedItemCount => _items.Count;

    public static bool IsValidPdfMagicByte(byte[] data) =>
        data.Length >= 5 && data[0] == (byte)'%' && data[1] == (byte)'P' && data[2] == (byte)'D' && data[3] == (byte)'F' && data[4] == (byte)'-';

    public string UploadInvoicePdf(string invoiceNo, byte[] pdfBytes)
    {
        if (!IsValidPdfMagicByte(pdfBytes))
            throw new ArgumentException("File bukan PDF valid (magic-byte %PDF- gagal)");

        string key = $"invoices/JRF/2026/06/{invoiceNo}.pdf";
        _blobs[key] = pdfBytes;
        return IssueSignedUrl(key);
    }

    public string GenerateAndSendPoPdf(string poNo, string supplierEmail)
    {
        string key = $"po/JRF/2026/06/{poNo}.pdf";
        _blobs[key] = Encoding.UTF8.GetBytes($"%PDF-1.4\n% PURCHASE ORDER {poNo}\n%%EOF\n");
        if (_sentEmails.TryAdd($"PO:{poNo}:{supplierEmail}", true))
            Interlocked.Increment(ref _emailOutboxCount);
        return IssueSignedUrl(key);
    }

    public byte[] DownloadSignedBlob(string key, long expUnix, string sig)
    {
        if (_time.GetUtcNow().ToUnixTimeSeconds() > expUnix)
            throw new UnauthorizedAccessException("Signed URL sudah kedaluwarsa melewati 15 menit");

        byte[] expected = Encoding.UTF8.GetBytes(Sign($"{key}|{expUnix}"));
        byte[] actual = Encoding.UTF8.GetBytes(sig);
        if (expected.Length != actual.Length || !CryptographicOperations.FixedTimeEquals(expected, actual))
            throw new UnauthorizedAccessException("Signature URL tidak valid");

        return _blobs[key];
    }

    public BulkImportResult ImportItemsAtomic(IReadOnlyList<BulkItemRow> rows)
    {
        var errors = new List<BulkRowError>();
        var seenCodes = new HashSet<string>();

        foreach (BulkItemRow row in rows)
        {
            if (string.IsNullOrWhiteSpace(row.Code) || !seenCodes.Add(row.Code))
                errors.Add(new BulkRowError(row.RowNumber, "Kode item kosong atau duplikat"));
            if (row.UnitPrice < 0m)
                errors.Add(new BulkRowError(row.RowNumber, "Harga tidak boleh negatif"));
        }

        if (errors.Count > 0)
            return new BulkImportResult(false, 0, errors);

        foreach (BulkItemRow row in rows)
            _items[row.Code] = row;

        return new BulkImportResult(true, rows.Count, []);
    }

    private string IssueSignedUrl(string key)
    {
        long exp = _time.GetUtcNow().AddMinutes(15).ToUnixTimeSeconds();
        string sig = Sign($"{key}|{exp}");
        return $"/api/v1/blobs/download?key={Uri.EscapeDataString(key)}&exp={exp}&sig={sig}";
    }

    private string Sign(string payload)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_sasSecret));
        return Convert.ToHexStringLower(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload)));
    }
}
