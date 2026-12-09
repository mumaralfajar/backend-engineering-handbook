// File: src/Belajar.DataAccessApi/Domain/PurchaseOrderLine.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class PurchaseOrderLine
{
    private PurchaseOrderLine() { }

    internal PurchaseOrderLine(int lineNumber, Item item, decimal orderedQuantity, decimal unitPrice)
    {
        ArgumentNullException.ThrowIfNull(item);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(orderedQuantity);
        ArgumentOutOfRangeException.ThrowIfNegative(unitPrice);

        Id = Guid.CreateVersion7();
        LineNumber = lineNumber;
        Item = item;
        ItemId = item.Id;
        OrderedQuantity = orderedQuantity;
        UomCode = item.BaseUomCode;
        UnitPrice = unitPrice;
        Amount = CalculateAmount(orderedQuantity, unitPrice);
    }

    public Guid Id { get; private set; }
    public Guid PurchaseOrderId { get; private set; }
    public int LineNumber { get; private set; }
    public Guid ItemId { get; private set; }
    public Item Item { get; private set; } = null!;
    public decimal OrderedQuantity { get; private set; }
    public string UomCode { get; private set; } = "";
    public decimal UnitPrice { get; private set; }
    public decimal Amount { get; private set; }

    // BR-01: jumlah baris dibulatkan ke rupiah penuh, per baris.
    public static decimal CalculateAmount(decimal quantity, decimal unitPrice) =>
        Math.Round(quantity * unitPrice, 0, MidpointRounding.AwayFromZero);
}
