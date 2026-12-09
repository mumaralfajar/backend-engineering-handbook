// File: src/Belajar.DataAccessApi/Domain/Supplier.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class Supplier
{
    private Supplier() { }

    public Supplier(string code, string name, string? npwp, int paymentTermDays = 30)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentOutOfRangeException.ThrowIfNegative(paymentTermDays);

        Id = Guid.CreateVersion7();
        Code = code.Trim().ToUpperInvariant();
        Name = name.Trim();
        Npwp = string.IsNullOrWhiteSpace(npwp) ? null : npwp.Trim();
        PaymentTermDays = paymentTermDays;
        IsActive = true;
    }

    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public string? Npwp { get; private set; }
    public int PaymentTermDays { get; private set; }
    public bool IsActive { get; private set; }
}
