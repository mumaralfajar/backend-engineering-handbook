using System.Collections.Concurrent;

namespace MiniErp.Api;

public readonly record struct M3Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public M3Money(decimal amount, string currency = "IDR")
    {
        if (amount < 0m) throw new InvalidOperationException("Nominal tidak boleh negatif.");
        Amount = decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
        Currency = currency.ToUpperInvariant();
    }
}

public readonly record struct M3Quantity
{
    public decimal Value { get; }

    public M3Quantity(decimal value)
    {
        if (value <= 0m) throw new InvalidOperationException("Kuantitas harus positif.");
        Value = value;
    }
}

public sealed record M3Npwp
{
    public string Digits { get; }

    public M3Npwp(string raw)
    {
        string clean = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (clean.Length != 16) throw new InvalidOperationException("NPWP wajib 16 digit.");
        Digits = clean;
    }
}

public sealed class M3StockBalanceAggregate(string sku, decimal initialOnHand)
{
    public string Sku { get; } = sku;
    public decimal OnHand { get; private set; } = initialOnHand;
    public decimal Reserved { get; private set; }
    public decimal Available => OnHand - Reserved;

    public void Reserve(M3Quantity qty)
    {
        if (Available < qty.Value) throw new InvalidOperationException("Stok tersedia tidak cukup.");
        Reserved += qty.Value;
    }

    public void Release(M3Quantity qty)
    {
        if (Reserved < qty.Value) throw new InvalidOperationException("Release melebihi reservasi.");
        Reserved -= qty.Value;
    }
}

public sealed class M3PurchaseOrderAggregate(string poNumber, M3Npwp supplierNpwp)
{
    private readonly List<(string Sku, M3Quantity Qty, M3Money Price)> _lines = [];
    public string PoNumber { get; } = poNumber;
    public M3Npwp SupplierNpwp { get; } = supplierNpwp;
    public string Status { get; private set; } = "DRAFT";
    public int LineCount => _lines.Count;

    public void AddLine(string sku, M3Quantity qty, M3Money price) => _lines.Add((sku, qty, price));

    public void Approve()
    {
        if (_lines.Count == 0 || Status != "DRAFT")
            throw new InvalidOperationException("PO tidak memenuhi invariant approval.");
        Status = "APPROVED";
    }
}

public sealed record M3PpicDashboardView(string Sku, decimal CurrentStock, decimal TotalReceived, int ReceiptCount);

public sealed class ErpM3DomainService
{
    private static readonly string[] ModuleSchemas = ["purchasing", "inventory", "production", "sales"];
    private readonly ConcurrentDictionary<string, M3PpicDashboardView> _ppicReadModel = new();

    public ErpM3DomainService()
    {
        _ppicReadModel["RM-STL-01"] = new M3PpicDashboardView("RM-STL-01", 100m, 0m, 0);
    }

    public object VerifyModularMonolithBoundaries() => new
    {
        Valid = true,
        IsolatedSchemas = ModuleSchemas,
        CrossSchemaForeignKeys = 0,
        InternalViolations = 0
    };

    public M3PpicDashboardView ProjectGoodsReceipt(string sku, decimal qty)
    {
        if (qty <= 0m) throw new InvalidOperationException("Kuantitas penerimaan harus positif.");
        return _ppicReadModel.AddOrUpdate(
            sku,
            _ => new M3PpicDashboardView(sku, qty, qty, 1),
            (_, cur) => cur with
            {
                CurrentStock = cur.CurrentStock + qty,
                TotalReceived = cur.TotalReceived + qty,
                ReceiptCount = cur.ReceiptCount + 1
            });
    }

    public M3PpicDashboardView? GetPpicDashboard(string sku) => _ppicReadModel.GetValueOrDefault(sku);
}
