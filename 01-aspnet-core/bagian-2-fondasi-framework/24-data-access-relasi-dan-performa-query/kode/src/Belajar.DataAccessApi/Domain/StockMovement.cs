// File: src/Belajar.DataAccessApi/Domain/StockMovement.cs
namespace Belajar.DataAccessApi.Domain;

// Satu baris kartu stok. Tabel ini hanya bertambah, sehingga cepat menjadi besar.
public sealed class StockMovement
{
    private StockMovement() { }

    public StockMovement(
        Item item,
        Warehouse warehouse,
        StockMovementType movementType,
        decimal quantity,
        string sourceDocument,
        DateTimeOffset occurredAtUtc)
    {
        ArgumentNullException.ThrowIfNull(item);
        ArgumentNullException.ThrowIfNull(warehouse);
        ArgumentException.ThrowIfNullOrWhiteSpace(sourceDocument);

        ItemId = item.Id;
        WarehouseId = warehouse.Id;
        MovementType = movementType;
        Quantity = quantity;
        SourceDocument = sourceDocument.Trim();
        OccurredAtUtc = occurredAtUtc.ToUniversalTime();
    }

    // bigint identity: clustered index terus bertambah di ujung.
    public long Id { get; private set; }
    public Guid ItemId { get; private set; }
    public Guid WarehouseId { get; private set; }
    public StockMovementType MovementType { get; private set; }
    public decimal Quantity { get; private set; }
    public string SourceDocument { get; private set; } = "";
    public DateTimeOffset OccurredAtUtc { get; private set; }
}
