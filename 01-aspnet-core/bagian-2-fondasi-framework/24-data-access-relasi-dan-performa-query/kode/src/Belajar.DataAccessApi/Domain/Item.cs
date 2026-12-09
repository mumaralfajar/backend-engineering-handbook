// File: src/Belajar.DataAccessApi/Domain/Item.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class Item
{
    private readonly List<Supplier> _approvedSuppliers = [];

    private Item() { }

    public Item(
        string code,
        string name,
        ItemType itemType,
        string baseUomCode,
        decimal safetyStock,
        decimal reorderPoint,
        decimal standardCostIdr,
        int leadTimeDays,
        DateTimeOffset createdAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(baseUomCode);
        ArgumentOutOfRangeException.ThrowIfNegative(safetyStock);
        ArgumentOutOfRangeException.ThrowIfNegative(reorderPoint);
        ArgumentOutOfRangeException.ThrowIfNegative(standardCostIdr);
        ArgumentOutOfRangeException.ThrowIfNegative(leadTimeDays);

        Id = Guid.CreateVersion7();
        Code = code.Trim().ToUpperInvariant();
        Name = name.Trim();
        ItemType = itemType;
        BaseUomCode = baseUomCode.Trim().ToUpperInvariant();
        SafetyStock = safetyStock;
        ReorderPoint = reorderPoint;
        StandardCostIdr = standardCostIdr;
        LeadTimeDays = leadTimeDays;
        IsActive = true;
        CreatedAtUtc = createdAtUtc;
    }

    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public ItemType ItemType { get; private set; }
    public string BaseUomCode { get; private set; } = "";
    public decimal SafetyStock { get; private set; }
    public decimal ReorderPoint { get; private set; }
    public decimal StandardCostIdr { get; private set; }
    public int LeadTimeDays { get; private set; }
    public bool IsActive { get; private set; }
    public DateTimeOffset CreatedAtUtc { get; private set; }
    public DateTimeOffset? UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    // Sisi lain relasi many-to-many dengan Supplier.
    public IReadOnlyCollection<Supplier> ApprovedSuppliers => _approvedSuppliers;

    public void UpdateDetails(
        string name,
        decimal safetyStock,
        decimal reorderPoint,
        decimal standardCostIdr,
        int leadTimeDays,
        DateTimeOffset updatedAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentOutOfRangeException.ThrowIfNegative(safetyStock);
        ArgumentOutOfRangeException.ThrowIfNegative(reorderPoint);
        ArgumentOutOfRangeException.ThrowIfNegative(standardCostIdr);
        ArgumentOutOfRangeException.ThrowIfNegative(leadTimeDays);

        Name = name.Trim();
        SafetyStock = safetyStock;
        ReorderPoint = reorderPoint;
        StandardCostIdr = standardCostIdr;
        LeadTimeDays = leadTimeDays;
        UpdatedAtUtc = updatedAtUtc;
    }

    public void UpdateThresholds(decimal safetyStock, decimal reorderPoint, DateTimeOffset updatedAtUtc)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(safetyStock);
        ArgumentOutOfRangeException.ThrowIfNegative(reorderPoint);

        SafetyStock = safetyStock;
        ReorderPoint = reorderPoint;
        UpdatedAtUtc = updatedAtUtc;
    }

    public void Deactivate(DateTimeOffset updatedAtUtc)
    {
        IsActive = false;
        UpdatedAtUtc = updatedAtUtc;
    }
}
