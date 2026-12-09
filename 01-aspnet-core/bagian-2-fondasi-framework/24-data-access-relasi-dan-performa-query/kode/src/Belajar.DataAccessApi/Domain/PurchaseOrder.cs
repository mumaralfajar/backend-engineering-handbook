// File: src/Belajar.DataAccessApi/Domain/PurchaseOrder.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class PurchaseOrder
{
    private readonly List<PurchaseOrderLine> _lines = [];

    private PurchaseOrder() { }

    public PurchaseOrder(
        string number,
        Supplier supplier,
        Warehouse? destinationWarehouse,
        DateOnly orderDate,
        ShippingAddress shipTo,
        DateTimeOffset createdAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(number);
        ArgumentNullException.ThrowIfNull(supplier);
        ArgumentNullException.ThrowIfNull(shipTo);

        Id = Guid.CreateVersion7();
        Number = number.Trim().ToUpperInvariant();
        Supplier = supplier;
        SupplierId = supplier.Id;
        DestinationWarehouse = destinationWarehouse;
        DestinationWarehouseId = destinationWarehouse?.Id;
        OrderDate = orderDate;
        ShipTo = shipTo;
        Status = PurchaseOrderStatus.Draft;
        CreatedAtUtc = createdAtUtc;
    }

    public Guid Id { get; private set; }
    public string Number { get; private set; } = "";

    // Relasi wajib: foreign key tidak nullable.
    public Guid SupplierId { get; private set; }
    public Supplier Supplier { get; private set; } = null!;

    // Relasi opsional: gudang tujuan boleh belum ditentukan.
    public Guid? DestinationWarehouseId { get; private set; }
    public Warehouse? DestinationWarehouse { get; private set; }

    public DateOnly OrderDate { get; private set; }
    public PurchaseOrderStatus Status { get; private set; }
    public ShippingAddress ShipTo { get; private set; } = null!;
    public decimal TotalAmount { get; private set; }
    public DateTimeOffset CreatedAtUtc { get; private set; }

    public IReadOnlyCollection<PurchaseOrderLine> Lines => _lines;

    public void AddLine(Item item, decimal orderedQuantity, decimal unitPrice)
    {
        var line = new PurchaseOrderLine(_lines.Count + 1, item, orderedQuantity, unitPrice);
        _lines.Add(line);
        TotalAmount += line.Amount;
    }

    public void Issue() => Status = PurchaseOrderStatus.Issued;
}
