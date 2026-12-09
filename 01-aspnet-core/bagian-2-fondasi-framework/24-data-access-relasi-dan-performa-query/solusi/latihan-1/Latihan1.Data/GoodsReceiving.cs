// File: solusi/latihan-1/Latihan1.Data/GoodsReceiving.cs
namespace Latihan1.Data;

public sealed class Warehouse
{
    public int Id { get; set; }
    public required string Code { get; set; }
}

public sealed class Carrier
{
    public int Id { get; set; }
    public required string Name { get; set; }
}

public sealed class GoodsReceipt
{
    private readonly List<GoodsReceiptLine> _lines = [];

    public int Id { get; set; }
    public required string Number { get; set; }
    public int WarehouseId { get; set; }
    public Warehouse Warehouse { get; set; } = null!;

    // Nullable: penerimaan boleh diantar sendiri oleh supplier.
    public int? CarrierId { get; set; }
    public Carrier? Carrier { get; set; }

    public IReadOnlyCollection<GoodsReceiptLine> Lines => _lines;

    public void AddLine(string itemCode, decimal quantity)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(itemCode);
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(quantity, 0m);
        _lines.Add(new GoodsReceiptLine { ItemCode = itemCode.Trim(), Quantity = quantity });
    }
}

public sealed class GoodsReceiptLine
{
    public int Id { get; set; }
    public int GoodsReceiptId { get; set; }
    public required string ItemCode { get; set; }
    public decimal Quantity { get; set; }
}
