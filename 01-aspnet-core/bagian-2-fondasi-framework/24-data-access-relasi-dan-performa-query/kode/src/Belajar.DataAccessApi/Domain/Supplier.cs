// File: src/Belajar.DataAccessApi/Domain/Supplier.cs
namespace Belajar.DataAccessApi.Domain;

public sealed class Supplier
{
    private readonly List<SupplierContact> _contacts = [];
    private readonly List<Item> _approvedItems = [];
    private readonly List<PurchaseOrder> _purchaseOrders = [];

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

    // EF Core mengisi field privatnya langsung, kode luar hanya bisa membaca koleksinya.
    public IReadOnlyCollection<SupplierContact> Contacts => _contacts;
    public IReadOnlyCollection<Item> ApprovedItems => _approvedItems;
    public IReadOnlyCollection<PurchaseOrder> PurchaseOrders => _purchaseOrders;

    public void AddContact(string name, string email) => _contacts.Add(new SupplierContact(name, email));

    public void ApproveItem(Item item)
    {
        ArgumentNullException.ThrowIfNull(item);
        if (!_approvedItems.Contains(item))
        {
            _approvedItems.Add(item);
        }
    }

    public bool RevokeItem(Item item) => _approvedItems.Remove(item);
}
