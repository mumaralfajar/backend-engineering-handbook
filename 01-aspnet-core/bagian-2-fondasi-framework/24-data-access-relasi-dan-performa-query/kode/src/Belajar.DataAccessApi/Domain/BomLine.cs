// File: src/Belajar.DataAccessApi/Domain/BomLine.cs
namespace Belajar.DataAccessApi.Domain;

// Join entity dengan payload: menghubungkan BOM dengan item komponen, plus jumlah dan faktor susut.
public sealed class BomLine
{
    private BomLine() { }

    internal BomLine(Item component, decimal quantityPer, decimal scrapFactor)
    {
        ArgumentNullException.ThrowIfNull(component);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(quantityPer);
        ArgumentOutOfRangeException.ThrowIfNegative(scrapFactor);

        ComponentItem = component;
        ComponentItemId = component.Id;
        QuantityPer = quantityPer;
        ScrapFactor = scrapFactor;
    }

    public Guid BomId { get; private set; }
    public Guid ComponentItemId { get; private set; }
    public Item ComponentItem { get; private set; } = null!;
    public decimal QuantityPer { get; private set; }
    public decimal ScrapFactor { get; private set; }
}
