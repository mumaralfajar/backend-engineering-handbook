// File: src/Belajar.DataAccessApi/Endpoints/PurchaseOrderEndpoints.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Belajar.DataAccessApi.Queries;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Endpoints;

public sealed record ShipToRequest(string? Street, string? City, string? PostalCode);

public sealed record PurchaseOrderLineRequest(string? ItemCode, decimal? Quantity, decimal? UnitPrice);

public sealed record CreatePurchaseOrderRequest(
    string? Number,
    string? SupplierCode,
    string? WarehouseCode,
    string? OrderDate,
    ShipToRequest? ShipTo,
    IReadOnlyList<PurchaseOrderLineRequest?>? Lines);

public static class PurchaseOrderEndpoints
{
    private const int MaxLines = 100;
    private const decimal MaxQuantity = 1_000_000m;
    private const decimal MaxUnitPrice = 1_000_000_000m;
    private const decimal MaxTotal = 999_999_999_999_999m; // muat di decimal(19,4)

    public static void MapPurchaseOrderEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/purchase-orders");

        group.MapGet("/", async Task<IResult> (
            ErpDbContext db,
            CancellationToken ct,
            string? page,
            string? pageSize,
            string? supplierCode,
            string? status,
            string? from,
            string? to,
            string? sort) =>
        {
            var errors = new Dictionary<string, string[]>();
            var pageNumber = RequestParsing.Integer(errors, "page", page, fallback: 1, max: 100_000);
            var size = RequestParsing.Integer(errors, "pageSize", pageSize, fallback: 20, max: 100);
            var fromDate = RequestParsing.Date(errors, "from", from);
            var toDate = RequestParsing.Date(errors, "to", to);
            var parsedStatus = RequestParsing.Name<PurchaseOrderStatus>(status);
            if (status is not null && parsedStatus is null)
            {
                errors["status"] = ["Status tidak dikenal."];
            }

            var sortKey = sort ?? PurchaseOrderQueries.SortKeys[0];
            if (!PurchaseOrderQueries.SortKeys.Contains(sortKey))
            {
                errors["sort"] = [$"Pilih salah satu: {string.Join(", ", PurchaseOrderQueries.SortKeys)}."];
            }

            if (fromDate > toDate)
            {
                errors["to"] = ["Tanggal akhir tidak boleh sebelum tanggal awal."];
            }

            if (errors.Count > 0)
            {
                return TypedResults.ValidationProblem(errors);
            }

            var filter = new PurchaseOrderFilter(
                supplierCode is null ? null : RequestParsing.Code(supplierCode),
                parsedStatus, fromDate, toDate, sortKey, pageNumber, size);
            return TypedResults.Ok(await PurchaseOrderQueries.ListAsync(db, filter, ct));
        });

        group.MapGet("/{id:guid}", async Task<IResult> (Guid id, ErpDbContext db, CancellationToken ct) =>
        {
            var order = await PurchaseOrderQueries.FindAsync(db, id, ct);
            return order is null ? TypedResults.NotFound() : TypedResults.Ok(order);
        });

        group.MapPost("/", CreateAsync);
    }

    private static async Task<IResult> CreateAsync(
        CreatePurchaseOrderRequest request, ErpDbContext db, TimeProvider clock, CancellationToken ct)
    {
        var errors = Validate(request);
        var orderDate = RequestParsing.Date(errors, "orderDate", request.OrderDate);
        if (request.OrderDate is null)
        {
            errors["orderDate"] = ["Wajib diisi."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // Tanda ! dan .Value di bawah aman karena Validate sudah menolak nilai kosong.
        var supplierCode = RequestParsing.Code(request.SupplierCode!);
        var supplier = await db.Suppliers.SingleOrDefaultAsync(s => s.Code == supplierCode && s.IsActive, ct);
        if (supplier is null)
        {
            errors["supplierCode"] = ["Supplier aktif dengan kode ini tidak ditemukan."];
        }

        Warehouse? warehouse = null;
        if (request.WarehouseCode is not null)
        {
            var warehouseCode = RequestParsing.Code(request.WarehouseCode);
            warehouse = await db.Warehouses.SingleOrDefaultAsync(w => w.Code == warehouseCode && w.IsActive, ct);
            if (warehouse is null)
            {
                errors["warehouseCode"] = ["Gudang aktif dengan kode ini tidak ditemukan."];
            }
        }

        // Semua item diambil dengan satu query, bukan satu query per baris PO.
        var itemCodes = request.Lines!.Select(l => RequestParsing.Code(l!.ItemCode!)).Distinct().ToList();
        var items = await db.Items
            .Where(i => itemCodes.Contains(i.Code) && i.IsActive)
            .ToDictionaryAsync(i => i.Code, ct);
        var unknown = itemCodes.Where(code => !items.ContainsKey(code)).ToList();
        if (unknown.Count > 0)
        {
            errors["lines"] = [$"Item tidak ditemukan: {string.Join(", ", unknown)}."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var shipTo = new ShippingAddress(
            request.ShipTo!.Street!.Trim(), request.ShipTo.City!.Trim(), request.ShipTo.PostalCode!.Trim());
        var order = new PurchaseOrder(
            request.Number!, supplier!, warehouse, orderDate!.Value, shipTo, clock.GetUtcNow());
        foreach (var line in request.Lines!)
        {
            order.AddLine(items[RequestParsing.Code(line!.ItemCode!)], line.Quantity!.Value, line.UnitPrice!.Value);
        }

        if (order.TotalAmount > MaxTotal)
        {
            return TypedResults.ValidationProblem(new Dictionary<string, string[]>
            {
                ["lines"] = [$"Total PO melebihi {MaxTotal}."],
            });
        }

        // Add pada root menandai seluruh graph (header dan baris) sebagai Added.
        db.PurchaseOrders.Add(order);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (SqlServerErrors.IsUniqueViolation(ex))
        {
            return TypedResults.Problem(
                title: $"Nomor PO {order.Number} sudah terdaftar.",
                statusCode: StatusCodes.Status409Conflict);
        }

        var created = await PurchaseOrderQueries.FindAsync(db, order.Id, ct);
        return TypedResults.Created($"/api/v1/purchase-orders/{order.Id}", created);
    }

    private static Dictionary<string, string[]> Validate(CreatePurchaseOrderRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        Text(errors, "number", request.Number, 32);
        var number = request.Number?.Trim();
        if (!string.IsNullOrEmpty(number)
            && !number.All(c => char.IsAsciiLetterOrDigit(c) || c is '/' or '-'))
        {
            errors["number"] = ["Hanya huruf A-Z, angka, '/', dan '-'."];
        }

        Text(errors, "supplierCode", request.SupplierCode, 24);
        Text(errors, "shipTo.street", request.ShipTo?.Street, 200);
        Text(errors, "shipTo.city", request.ShipTo?.City, 80);
        Text(errors, "shipTo.postalCode", request.ShipTo?.PostalCode, 10);

        if (request.Lines is null || request.Lines.Count is 0 or > MaxLines)
        {
            errors["lines"] = [$"Isi 1 sampai {MaxLines} baris."];
        }
        else if (request.Lines.Any(l => l is null
            || string.IsNullOrWhiteSpace(l.ItemCode)
            || !IsValid(l.Quantity, MaxQuantity) || l.Quantity == 0
            || !IsValid(l.UnitPrice, MaxUnitPrice)))
        {
            errors["lines"] =
            [
                $"Setiap baris butuh itemCode, quantity di atas 0 sampai {MaxQuantity}, " +
                $"dan unitPrice 0 sampai {MaxUnitPrice}, maksimal 4 angka desimal.",
            ];
        }

        return errors;
    }

    private static bool IsValid(decimal? value, decimal max) =>
        value is { } v && v >= 0 && v <= max && decimal.Round(v, 4) == v;

    private static void Text(Dictionary<string, string[]> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors[field] = ["Wajib diisi."];
        }
        else if (value.Trim().Length > maxLength)
        {
            errors[field] = [$"Maksimal {maxLength} karakter."];
        }
    }
}
