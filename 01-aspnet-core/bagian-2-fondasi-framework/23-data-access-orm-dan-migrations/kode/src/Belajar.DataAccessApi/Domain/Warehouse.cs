// File: src/Belajar.DataAccessApi/Domain/Warehouse.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class Warehouse
{
    private Warehouse() { }

    public Warehouse(string code, string name, string city, bool isLegacyManaged = false)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(city);

        Id = Guid.CreateVersion7();
        Code = code.Trim().ToUpperInvariant();
        Name = name.Trim();
        City = city.Trim();
        IsLegacyManaged = isLegacyManaged;
        IsActive = true;
    }

    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public string City { get; private set; } = "";
    public bool IsLegacyManaged { get; private set; }
    public bool IsActive { get; private set; }
}
