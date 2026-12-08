// File: src/Belajar.ValidationApi/Domain/ManufacturingModels.cs
using System.Collections.Concurrent;
using System.ComponentModel.DataAnnotations;

namespace Belajar.ValidationApi.Domain;

public sealed record CreateMaterialRequest : IValidatableObject
{
    [Required(ErrorMessage = "SKU bahan baku wajib diisi.")]
    [RegularExpression(
        @"^JRF-[A-Z0-9]{4}$",
        ErrorMessage = "Format SKU wajib 'JRF-' diikuti 4 huruf kapital atau angka.")]
    public string Sku { get; init; } = string.Empty;

    [Required(ErrorMessage = "Nama bahan baku wajib diisi.")]
    [StringLength(80, MinimumLength = 3, ErrorMessage = "Nama bahan baku harus 3-80 karakter.")]
    public string Name { get; init; } = string.Empty;

    [Range(typeof(decimal), "1000", "500000000", ErrorMessage = "Harga satuan harus di antara Rp 1.000 dan Rp 500.000.000.")]
    public decimal UnitCostIdr { get; init; }

    public bool IsHazardous { get; init; }

    [Range(1, 365, ErrorMessage = "Maksimum hari simpan harus antara 1 dan 365 hari.")]
    public int MaxStorageDays { get; init; } = 180;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (IsHazardous && MaxStorageDays > 90)
        {
            yield return new ValidationResult(
                "Bahan berbahaya hanya boleh disimpan maksimal 90 hari di gudang PT Jati Rekaan Furnitama.",
                [nameof(MaxStorageDays), nameof(IsHazardous)]);
        }
    }
}

public sealed record MaterialResponse(
    string Sku,
    string Name,
    decimal UnitCostIdr,
    bool IsHazardous,
    int MaxStorageDays,
    DateTimeOffset CreatedAtUtc);

// Tanpa DataAnnotations agar seluruh aturan ditangani oleh FluentValidation.
public sealed record CreateWorkOrderRequest(
    string OrderNumber,
    string MaterialSku,
    int Quantity,
    decimal BudgetLimitIdr,
    DateTimeOffset StartDateUtc,
    DateTimeOffset DueDateUtc,
    bool RushOrder);

public sealed record WorkOrderResponse(
    string OrderNumber,
    string MaterialSku,
    int Quantity,
    decimal EstimatedTotalIdr,
    DateTimeOffset StartDateUtc,
    DateTimeOffset DueDateUtc,
    DateTimeOffset CreatedAtUtc);

public sealed class ManufacturingStore(TimeProvider timeProvider)
{
    private readonly ConcurrentDictionary<string, MaterialResponse> _materials = new(
        [
            KeyValuePair.Create(
                "JRF-KAYU",
                new MaterialResponse(
                    "JRF-KAYU",
                    "Kayu Jati Perhutani Grade A",
                    1_250_000m,
                    false,
                    365,
                    new DateTimeOffset(2026, 1, 10, 2, 0, 0, TimeSpan.Zero))),
            KeyValuePair.Create(
                "JRF-PERN",
                new MaterialResponse(
                    "JRF-PERN",
                    "Pernis Poliuretan Semi-Matte",
                    420_000m,
                    true,
                    60,
                    new DateTimeOffset(2026, 1, 10, 2, 30, 0, TimeSpan.Zero))),
        ],
        StringComparer.OrdinalIgnoreCase);

    private readonly ConcurrentDictionary<string, WorkOrderResponse> _workOrders = new(
        StringComparer.OrdinalIgnoreCase);

    public MaterialResponse AddMaterial(CreateMaterialRequest request)
    {
        var sku = request.Sku.Trim().ToUpperInvariant();
        var item = new MaterialResponse(
            sku,
            request.Name.Trim(),
            request.UnitCostIdr,
            request.IsHazardous,
            request.MaxStorageDays,
            timeProvider.GetUtcNow());

        if (!_materials.TryAdd(sku, item))
        {
            throw new DomainConflictException("Material", sku);
        }

        return item;
    }

    public MaterialResponse GetMaterial(string sku)
    {
        if (!_materials.TryGetValue(sku, out var item))
        {
            throw new DomainNotFoundException("Material", sku);
        }

        return item;
    }

    public WorkOrderResponse CreateWorkOrder(CreateWorkOrderRequest request)
    {
        var material = GetMaterial(request.MaterialSku);
        var orderNumber = request.OrderNumber.Trim().ToUpperInvariant();

        if (_workOrders.ContainsKey(orderNumber))
        {
            throw new DomainConflictException("WorkOrder", orderNumber);
        }

        if (request.RushOrder && request.Quantity > 200)
        {
            throw new BusinessRuleViolationException(
                "RUSH_CAPACITY_EXCEEDED",
                "Work order prioritas kilat maksimal memesan 200 unit per batch.");
        }

        var estimatedTotal = material.UnitCostIdr * request.Quantity;
        if (estimatedTotal > request.BudgetLimitIdr)
        {
            throw new BusinessRuleViolationException(
                "BUDGET_LIMIT_EXCEEDED",
                $"Estimasi biaya Rp {estimatedTotal:N0} melebihi batas anggaran Rp {request.BudgetLimitIdr:N0}.");
        }

        var order = new WorkOrderResponse(
            orderNumber,
            material.Sku,
            request.Quantity,
            estimatedTotal,
            request.StartDateUtc.ToUniversalTime(),
            request.DueDateUtc.ToUniversalTime(),
            timeProvider.GetUtcNow());

        if (!_workOrders.TryAdd(orderNumber, order))
        {
            throw new DomainConflictException("WorkOrder", orderNumber);
        }

        return order;
    }

    public WorkOrderResponse GetWorkOrder(string orderNumber)
    {
        if (!_workOrders.TryGetValue(orderNumber, out var order))
        {
            throw new DomainNotFoundException("WorkOrder", orderNumber);
        }

        return order;
    }
}
