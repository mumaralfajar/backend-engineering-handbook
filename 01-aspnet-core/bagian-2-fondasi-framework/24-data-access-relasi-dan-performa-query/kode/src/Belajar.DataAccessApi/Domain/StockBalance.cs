// File: src/Belajar.DataAccessApi/Domain/StockBalance.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class StockBalance
{
    private StockBalance() { }

    public StockBalance(Item item, Warehouse warehouse, decimal onHandQuantity, decimal totalValue)
    {
        ArgumentNullException.ThrowIfNull(item);
        ArgumentNullException.ThrowIfNull(warehouse);
        ArgumentOutOfRangeException.ThrowIfNegative(onHandQuantity);
        ArgumentOutOfRangeException.ThrowIfNegative(totalValue);

        Item = item;
        ItemId = item.Id;
        Warehouse = warehouse;
        WarehouseId = warehouse.Id;
        OnHandQuantity = onHandQuantity;
        TotalValue = totalValue;
    }

    public Guid ItemId { get; private set; }
    public Item Item { get; private set; } = null!;
    public Guid WarehouseId { get; private set; }
    public Warehouse Warehouse { get; private set; } = null!;
    public decimal OnHandQuantity { get; private set; }
    public decimal TotalValue { get; private set; }
}
