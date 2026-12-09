// File: src/Belajar.DataAccessApi/Queries/PurchaseOrderQueries.cs
using System.Text.Json.Serialization;
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Queries;

public sealed record PurchaseOrderSummary(
    Guid Id,
    string Number,
    DateOnly OrderDate,
    [property: JsonConverter(typeof(JsonStringEnumConverter<PurchaseOrderStatus>))]
    PurchaseOrderStatus Status,
    string SupplierCode,
    string SupplierName,
    string? WarehouseCode,
    int LineCount,
    decimal TotalAmount);

public sealed record PurchaseOrderLineDto(
    int LineNumber,
    string ItemCode,
    string ItemName,
    decimal OrderedQuantity,
    string UomCode,
    decimal UnitPrice,
    decimal Amount);

public sealed record PurchaseOrderDetail(
    Guid Id,
    string Number,
    DateOnly OrderDate,
    [property: JsonConverter(typeof(JsonStringEnumConverter<PurchaseOrderStatus>))]
    PurchaseOrderStatus Status,
    string SupplierCode,
    string? WarehouseCode,
    ShippingAddress ShipTo,
    decimal TotalAmount,
    IReadOnlyList<PurchaseOrderLineDto> Lines);

public sealed record PagedResponse<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);

public sealed record PurchaseOrderFilter(
    string? SupplierCode,
    PurchaseOrderStatus? Status,
    DateOnly? From,
    DateOnly? To,
    string Sort,
    int Page,
    int PageSize);

public static class PurchaseOrderQueries
{
    public static readonly string[] SortKeys = ["-orderDate", "orderDate", "number", "-number"];

    public static async Task<PagedResponse<PurchaseOrderSummary>> ListAsync(
        ErpDbContext db, PurchaseOrderFilter filter, CancellationToken ct)
    {
        IQueryable<PurchaseOrder> query = db.PurchaseOrders.AsNoTracking();
        if (filter.SupplierCode is not null)
        {
            query = query.Where(o => o.Supplier.Code == filter.SupplierCode);
        }

        if (filter.Status is not null)
        {
            query = query.Where(o => o.Status == filter.Status);
        }

        if (filter.From is not null)
        {
            query = query.Where(o => o.OrderDate >= filter.From);
        }

        if (filter.To is not null)
        {
            query = query.Where(o => o.OrderDate <= filter.To);
        }

        var total = await query.CountAsync(ct);

        // Number unik, sehingga urutan selalu pasti dan halaman tidak tumpang tindih.
        var ordered = filter.Sort switch
        {
            "orderDate" => query.OrderBy(o => o.OrderDate).ThenBy(o => o.Number),
            "number" => query.OrderBy(o => o.Number),
            "-number" => query.OrderByDescending(o => o.Number),
            _ => query.OrderByDescending(o => o.OrderDate).ThenByDescending(o => o.Number),
        };

        // Satu SELECT: nama supplier, kode gudang, dan jumlah baris dihitung database.
        var items = await ordered
            .Skip((filter.Page - 1) * filter.PageSize)
            .Take(filter.PageSize)
            .Select(o => new PurchaseOrderSummary(
                o.Id,
                o.Number,
                o.OrderDate,
                o.Status,
                o.Supplier.Code,
                o.Supplier.Name,
                o.DestinationWarehouse!.Code,
                o.Lines.Count,
                o.TotalAmount))
            .ToListAsync(ct);

        return new PagedResponse<PurchaseOrderSummary>(items, filter.Page, filter.PageSize, total);
    }

    public static Task<PurchaseOrderDetail?> FindAsync(ErpDbContext db, Guid id, CancellationToken ct) =>
        db.PurchaseOrders
            .AsNoTracking()
            .Where(o => o.Id == id)
            .Select(o => new PurchaseOrderDetail(
                o.Id,
                o.Number,
                o.OrderDate,
                o.Status,
                o.Supplier.Code,
                o.DestinationWarehouse!.Code,
                o.ShipTo,
                o.TotalAmount,
                o.Lines
                    .OrderBy(l => l.LineNumber)
                    .Select(l => new PurchaseOrderLineDto(
                        l.LineNumber,
                        l.Item.Code,
                        l.Item.Name,
                        l.OrderedQuantity,
                        l.UomCode,
                        l.UnitPrice,
                        l.Amount))
                    .ToList()))
            .SingleOrDefaultAsync(ct);
}
