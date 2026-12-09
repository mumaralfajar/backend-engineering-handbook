// File: src/Belajar.DataAccessApi/Queries/SupplierQueries.cs
using Belajar.DataAccessApi.Data;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Queries;

public sealed record ContactDto(string Name, string Email);

public sealed record ApprovedItemDto(string Code, string Name);

public sealed record RecentOrderDto(string Number, DateOnly OrderDate, decimal TotalAmount);

public sealed record SupplierDetail(
    string Code,
    string Name,
    int PaymentTermDays,
    IReadOnlyList<ContactDto> Contacts,
    IReadOnlyList<ApprovedItemDto> ApprovedItems,
    IReadOnlyList<RecentOrderDto> RecentOrders);

public static class SupplierQueries
{
    public static Task<SupplierDetail?> FindAsync(ErpDbContext db, string code, CancellationToken ct) =>
        db.Suppliers
            .AsNoTracking()
            .Where(s => s.Code == code)
            .Select(s => new SupplierDetail(
                s.Code,
                s.Name,
                s.PaymentTermDays,
                s.Contacts.OrderBy(c => c.Email).Select(c => new ContactDto(c.Name, c.Email)).ToList(),
                s.ApprovedItems.OrderBy(i => i.Code).Select(i => new ApprovedItemDto(i.Code, i.Name)).ToList(),
                s.PurchaseOrders
                    .OrderByDescending(o => o.OrderDate).ThenByDescending(o => o.Number)
                    .Take(5)
                    .Select(o => new RecentOrderDto(o.Number, o.OrderDate, o.TotalAmount))
                    .ToList()))
            // Tiga koleksi sejajar. Satu JOIN besar akan mengalikan jumlah barisnya.
            .AsSplitQuery()
            .SingleOrDefaultAsync(ct);
}
