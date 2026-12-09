// File: src/Belajar.DataAccessApi/Domain/Bom.cs
namespace Belajar.DataAccessApi.Domain;

// Bill of materials: komponen untuk membuat satu unit item induk.
public sealed class Bom
{
    private readonly List<BomLine> _lines = [];

    private Bom() { }

    public Bom(Item parentItem, int version)
    {
        ArgumentNullException.ThrowIfNull(parentItem);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(version);

        Id = Guid.CreateVersion7();
        ParentItem = parentItem;
        ParentItemId = parentItem.Id;
        Version = version;
        IsActive = true;
    }

    public Guid Id { get; private set; }
    public Guid ParentItemId { get; private set; }
    public Item ParentItem { get; private set; } = null!;
    public int Version { get; private set; }
    public bool IsActive { get; private set; }

    public IReadOnlyCollection<BomLine> Lines => _lines;

    public void AddComponent(Item component, decimal quantityPer, decimal scrapFactor) =>
        _lines.Add(new BomLine(component, quantityPer, scrapFactor));
}
