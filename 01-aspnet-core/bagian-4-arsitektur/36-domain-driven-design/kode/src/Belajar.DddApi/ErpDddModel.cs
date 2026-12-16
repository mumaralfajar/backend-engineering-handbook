using System.Collections.Concurrent;

namespace Belajar.DddApi;

public sealed class DomainInvariantException(string message) : Exception(message);

public readonly record struct Money
{
    public decimal Amount { get; }
    public string Currency { get; }

    public Money(decimal amount, string currency = "IDR")
    {
        if (amount < 0m)
        {
            throw new DomainInvariantException("Nominal uang tidak boleh negatif.");
        }
        if (string.IsNullOrWhiteSpace(currency))
        {
            throw new DomainInvariantException("Mata uang wajib diisi.");
        }
        Amount = decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
        Currency = currency.ToUpperInvariant();
    }

    public Money Add(Money other)
    {
        if (Currency != other.Currency)
        {
            throw new DomainInvariantException($"Mata uang tidak cocok: {Currency} vs {other.Currency}.");
        }
        return new Money(Amount + other.Amount, Currency);
    }
}

public readonly record struct Quantity
{
    public decimal Value { get; }

    public Quantity(decimal value)
    {
        if (value <= 0m)
        {
            throw new DomainInvariantException("Kuantitas harus lebih dari nol.");
        }
        Value = value;
    }
}

public sealed record Npwp
{
    public string Digits { get; }

    public Npwp(string raw)
    {
        string normalized = new string((raw ?? string.Empty).Where(char.IsDigit).ToArray());
        if (normalized.Length != 16)
        {
            throw new DomainInvariantException("NPWP harus tepat 16 digit (PMK-112/PMK.03/2022).");
        }
        Digits = normalized;
    }
}

public sealed record StockReservedEvent(string Sku, decimal ReservedQty, decimal RemainingAvailable);

public sealed class StockBalanceAggregate(string sku, decimal initialOnHand)
{
    public string Sku { get; } = sku;
    public decimal OnHand { get; private set; } = initialOnHand;
    public decimal Reserved { get; private set; }

    public decimal Available => OnHand - Reserved;

    public StockReservedEvent Reserve(Quantity qty)
    {
        if (Available < qty.Value)
        {
            throw new DomainInvariantException($"Stok tersedia {Sku} ({Available}) tidak cukup untuk reservasi {qty.Value}.");
        }
        Reserved += qty.Value;
        return new StockReservedEvent(Sku, qty.Value, Available);
    }

    public void Release(Quantity qty)
    {
        if (Reserved < qty.Value)
        {
            throw new DomainInvariantException("Jumlah release melebihi stok yang di-reserve.");
        }
        Reserved -= qty.Value;
    }
}

public sealed record PurchaseOrderLine(string Sku, Quantity Qty, Money UnitPrice);

public sealed class PurchaseOrderAggregate(string poNumber, Npwp supplierNpwp)
{
    private readonly List<PurchaseOrderLine> _lines = [];
    public string PoNumber { get; } = poNumber;
    public Npwp SupplierNpwp { get; } = supplierNpwp;
    public string Status { get; private set; } = "DRAFT";
    public IReadOnlyCollection<PurchaseOrderLine> Lines => _lines.AsReadOnly();

    public void AddLine(string sku, Quantity qty, Money unitPrice)
    {
        if (Status != "DRAFT")
        {
            throw new DomainInvariantException("Hanya PO berstatus DRAFT yang boleh ditambah baris.");
        }
        _lines.Add(new PurchaseOrderLine(sku, qty, unitPrice));
    }

    public void Approve()
    {
        if (_lines.Count == 0)
        {
            throw new DomainInvariantException("Purchase Order tidak bisa di-approve tanpa minimal 1 baris item.");
        }
        if (Status != "DRAFT")
        {
            throw new DomainInvariantException("Purchase Order sudah diproses sebelumnya.");
        }
        Status = "APPROVED";
    }
}

public sealed class DddErpStore
{
    public ConcurrentDictionary<string, StockBalanceAggregate> Stocks { get; } = new();

    public DddErpStore()
    {
        Stocks["RM-STL-01"] = new StockBalanceAggregate("RM-STL-01", 100m);
    }
}
