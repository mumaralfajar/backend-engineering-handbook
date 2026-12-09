// File: src/Belajar.DataAccessApi/Domain/SupplierContact.cs
namespace Belajar.DataAccessApi.Domain;

// Owned type: tidak punya DbSet dan hanya bisa dicapai lewat Supplier.
public sealed class SupplierContact
{
    private SupplierContact() { }

    public SupplierContact(string name, string email)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(email);

        Name = name.Trim();
        Email = email.Trim();
    }

    public string Name { get; private set; } = "";
    public string Email { get; private set; } = "";
}
