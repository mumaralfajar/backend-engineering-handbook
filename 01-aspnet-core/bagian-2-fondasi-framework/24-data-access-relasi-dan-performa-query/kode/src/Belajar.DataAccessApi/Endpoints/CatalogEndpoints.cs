// File: src/Belajar.DataAccessApi/Endpoints/CatalogEndpoints.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Endpoints;

public sealed record ItemResponse(
    Guid Id,
    string Code,
    string Name,
    string ItemType,
    string BaseUomCode,
    decimal SafetyStock,
    decimal ReorderPoint,
    decimal StandardCostIdr,
    int LeadTimeDays,
    bool IsActive)
{
    public static ItemResponse From(Item item) => new(
        item.Id,
        item.Code,
        item.Name,
        item.ItemType.ToString(),
        item.BaseUomCode,
        item.SafetyStock,
        item.ReorderPoint,
        item.StandardCostIdr,
        item.LeadTimeDays,
        item.IsActive);
}

// Semua property nullable agar field yang tidak dikirim dijawab 400, bukan diam-diam menjadi 0.
public sealed record CreateItemRequest(
    string? Code,
    string? Name,
    string? ItemType,
    string? BaseUomCode,
    decimal? SafetyStock,
    decimal? ReorderPoint,
    decimal? StandardCostIdr,
    int? LeadTimeDays);

public sealed record UpdateItemRequest(
    string? Name,
    decimal? SafetyStock,
    decimal? ReorderPoint,
    decimal? StandardCostIdr,
    int? LeadTimeDays);

public static class CatalogEndpoints
{
    private const decimal MaxQuantity = 99_999_999_999_999.9999m; // decimal(18,4)
    private const decimal MaxAmount = 999_999_999_999_999.9999m; // decimal(19,4)

    public static void MapCatalogEndpoints(this WebApplication app)
    {
        app.MapGet("/health", async Task<IResult> (ErpDbContext db, CancellationToken ct) =>
        {
            var canConnect = await db.Database.CanConnectAsync(ct);
            return canConnect
                ? TypedResults.Ok(new { status = "healthy" })
                : TypedResults.Problem(
                    title: "Database tidak terjangkau.",
                    statusCode: StatusCodes.Status503ServiceUnavailable);
        });

        var v1 = app.MapGroup("/api/v1");

        v1.MapGet("/items", async Task<IResult> (ErpDbContext db, string? type, CancellationToken ct) =>
        {
            var itemType = ParseItemType(type);
            if (!string.IsNullOrEmpty(type) && itemType is null)
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["type"] = ["Tipe item tidak dikenal."],
                });
            }

            var query = db.Items.AsNoTracking();
            if (itemType is not null)
            {
                query = query.Where(i => i.ItemType == itemType.Value);
            }

            // Projection ke DTO hanya memilih kolom yang dikirim, dan tanpa tracking memory.
            var items = await query
                .OrderBy(i => i.Code)
                .Select(i => new ItemResponse(
                    i.Id,
                    i.Code,
                    i.Name,
                    i.ItemType.ToString(),
                    i.BaseUomCode,
                    i.SafetyStock,
                    i.ReorderPoint,
                    i.StandardCostIdr,
                    i.LeadTimeDays,
                    i.IsActive))
                .ToListAsync(ct);

            return TypedResults.Ok(items);
        });

        v1.MapGet("/items/{code}", async Task<IResult> (string code, ErpDbContext db, CancellationToken ct) =>
        {
            var normalized = code.Trim().ToUpperInvariant();
            var item = await db.Items
                .AsNoTracking()
                .Where(i => i.Code == normalized)
                .Select(i => new ItemResponse(
                    i.Id,
                    i.Code,
                    i.Name,
                    i.ItemType.ToString(),
                    i.BaseUomCode,
                    i.SafetyStock,
                    i.ReorderPoint,
                    i.StandardCostIdr,
                    i.LeadTimeDays,
                    i.IsActive))
                .FirstOrDefaultAsync(ct);

            return item is null ? TypedResults.NotFound() : TypedResults.Ok(item);
        });

        v1.MapPost("/items", async Task<IResult> (
            CreateItemRequest request,
            ErpDbContext db,
            TimeProvider timeProvider,
            CancellationToken ct) =>
        {
            var errors = ValidateCreate(request);
            if (errors.Count > 0)
            {
                return TypedResults.ValidationProblem(errors);
            }

            // Tanda ! dan .Value aman karena ValidateCreate sudah menolak nilai kosong.
            var item = new Item(
                request.Code!,
                request.Name!,
                ParseItemType(request.ItemType)!.Value,
                request.BaseUomCode!,
                request.SafetyStock!.Value,
                request.ReorderPoint!.Value,
                request.StandardCostIdr!.Value,
                request.LeadTimeDays!.Value,
                timeProvider.GetUtcNow());

            db.Items.Add(item);

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (SqlServerErrors.IsUniqueViolation(ex))
            {
                return TypedResults.Problem(
                    title: $"Kode item {item.Code} sudah terdaftar.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            return TypedResults.Created($"/api/v1/items/{item.Code}", ItemResponse.From(item));
        });

        v1.MapPut("/items/{code}", async Task<IResult> (
            string code,
            UpdateItemRequest request,
            ErpDbContext db,
            TimeProvider timeProvider,
            CancellationToken ct) =>
        {
            var errors = ValidateUpdate(request);
            if (errors.Count > 0)
            {
                return TypedResults.ValidationProblem(errors);
            }

            var normalized = code.Trim().ToUpperInvariant();
            // Query tracked: EF Core membandingkan snapshot asli dan hanya meng-UPDATE kolom yang berubah.
            var item = await db.Items.FirstOrDefaultAsync(i => i.Code == normalized, ct);
            if (item is null)
            {
                return TypedResults.NotFound();
            }

            item.UpdateDetails(
                request.Name!,
                request.SafetyStock!.Value,
                request.ReorderPoint!.Value,
                request.StandardCostIdr!.Value,
                request.LeadTimeDays!.Value,
                timeProvider.GetUtcNow());

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return await ConflictOrNotFoundAsync(db, normalized, ct);
            }

            return TypedResults.Ok(ItemResponse.From(item));
        });

        v1.MapDelete("/items/{code}", async Task<IResult> (string code, ErpDbContext db, CancellationToken ct) =>
        {
            var normalized = code.Trim().ToUpperInvariant();
            var item = await db.Items.FirstOrDefaultAsync(i => i.Code == normalized, ct);
            if (item is null)
            {
                return TypedResults.NotFound();
            }

            db.Items.Remove(item);

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                return await ConflictOrNotFoundAsync(db, normalized, ct);
            }
            catch (DbUpdateException ex) when (SqlServerErrors.IsConstraintViolation(ex))
            {
                // Foreign key Restrict: item masih dipakai PO, BOM, saldo, atau kartu stok.
                return TypedResults.Problem(
                    title: $"Item {normalized} masih dipakai data lain sehingga tidak bisa dihapus.",
                    statusCode: StatusCodes.Status409Conflict);
            }

            return TypedResults.NoContent();
        });

        v1.MapGet("/warehouses", async (ErpDbContext db, CancellationToken ct) =>
        {
            var warehouses = await db.Warehouses
                .AsNoTracking()
                .OrderBy(w => w.Code)
                .Select(w => new { w.Id, w.Code, w.Name, w.City, w.IsLegacyManaged, w.IsActive })
                .ToListAsync(ct);
            return TypedResults.Ok(warehouses);
        });

        v1.MapGet("/suppliers", async (ErpDbContext db, CancellationToken ct) =>
        {
            var suppliers = await db.Suppliers
                .AsNoTracking()
                .OrderBy(s => s.Code)
                .Select(s => new { s.Id, s.Code, s.Name, s.Npwp, s.PaymentTermDays, s.IsActive })
                .ToListAsync(ct);
            return TypedResults.Ok(suppliers);
        });
    }

    // rowversion tidak cocok: baris sudah diubah (409) atau sudah dihapus (404) oleh request lain.
    private static async Task<IResult> ConflictOrNotFoundAsync(ErpDbContext db, string code, CancellationToken ct) =>
        await db.Items.AsNoTracking().AnyAsync(i => i.Code == code, ct)
            ? TypedResults.Problem(
                title: $"Item {code} baru saja diubah proses lain. Muat ulang lalu coba lagi.",
                statusCode: StatusCodes.Status409Conflict)
            : TypedResults.NotFound();

    // Batas panjang dan presisi harus sama dengan ItemConfiguration. Tanpa pemeriksaan ini
    // SQL Server yang menolak (500) atau diam-diam membulatkan angkanya.
    private static Dictionary<string, string[]> ValidateCreate(CreateItemRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateCode(errors, request.Code);
        ValidateText(errors, "baseUomCode", request.BaseUomCode, 16);
        if (ParseItemType(request.ItemType) is null)
        {
            errors["itemType"] = ["Tipe item wajib diisi dengan nilai yang dikenal."];
        }
        MergeCommonErrors(
            errors, request.Name, request.SafetyStock, request.ReorderPoint, request.StandardCostIdr, request.LeadTimeDays);
        return errors;
    }

    private static Dictionary<string, string[]> ValidateUpdate(UpdateItemRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        MergeCommonErrors(
            errors, request.Name, request.SafetyStock, request.ReorderPoint, request.StandardCostIdr, request.LeadTimeDays);
        return errors;
    }

    private static void MergeCommonErrors(
        Dictionary<string, string[]> errors,
        string? name,
        decimal? safetyStock,
        decimal? reorderPoint,
        decimal? standardCostIdr,
        int? leadTimeDays)
    {
        ValidateText(errors, "name", name, 150);
        ValidateDecimal(errors, "safetyStock", safetyStock, MaxQuantity);
        ValidateDecimal(errors, "reorderPoint", reorderPoint, MaxQuantity);
        ValidateDecimal(errors, "standardCostIdr", standardCostIdr, MaxAmount);
        if (leadTimeDays is null or < 0)
        {
            errors["leadTimeDays"] = ["Lead time wajib diisi dan tidak boleh negatif."];
        }
    }

    private static void ValidateText(Dictionary<string, string[]> errors, string field, string? value, int maxLength)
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

    // Binding enum dan JsonStringEnumConverter menerima "RawMaterial,SemiFinished" lalu menggabungkan
    // nilainya menjadi SemiFinished. Karena itu hanya satu nama utuh yang diterima.
    private static ItemType? ParseItemType(string? value) =>
        Enum.GetValues<ItemType>()
            .Cast<ItemType?>()
            .FirstOrDefault(t => string.Equals(t.ToString(), value, StringComparison.OrdinalIgnoreCase));

    // Kode menjadi segmen URL dan isi header Location. Tanpa batas ini, karakter non-ASCII membuat
    // response 500 setelah baris tersimpan, dan "/" atau ".." membuat item tidak bisa diakses lagi.
    private static void ValidateCode(Dictionary<string, string[]> errors, string? value)
    {
        ValidateText(errors, "code", value, 32);
        var code = value?.Trim();
        if (!string.IsNullOrEmpty(code)
            && (!char.IsAsciiLetterOrDigit(code[0])
                || !code.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-')))
        {
            errors["code"] = ["Diawali huruf atau angka, lalu hanya huruf A-Z, angka, titik, '_', atau '-'."];
        }
    }

    private static void ValidateDecimal(Dictionary<string, string[]> errors, string field, decimal? value, decimal max)
    {
        if (value is null)
        {
            errors[field] = ["Wajib diisi."];
        }
        else if (value < 0 || value > max)
        {
            errors[field] = [$"Harus antara 0 dan {max}."];
        }
        else if (decimal.Round(value.Value, 4) != value)
        {
            errors[field] = ["Maksimal 4 angka di belakang koma."];
        }
    }
}
