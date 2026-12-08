// File: src/Belajar.RestApi/Contracts/ProductDtos.cs
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.RestApi.Contracts;

public sealed record CreateProductRequest(
    string Sku,
    string Name,
    ProductCategory Category,
    decimal UnitPriceIdr,
    decimal HppCostIdr,
    int StockQty,
    string? Notes
);

public sealed record ProductOffsetQuery(
    [FromQuery] int Page = 1,
    [FromQuery] int PageSize = 3,
    [FromQuery] ProductCategory? Category = null,
    [FromQuery] decimal? MinPriceIdr = null,
    [FromQuery] string Sort = "name_asc"
);

public sealed record ProductCursorQuery(
    [FromQuery] string? Cursor = null,
    [FromQuery] int Limit = 3,
    [FromQuery] ProductCategory? Category = null
);

public sealed record ProductResponseV1(
    int Id,
    string Sku,
    string Name,
    ProductCategory Category,
    decimal UnitPriceIdr,
    string? Notes,
    DateTimeOffset CreatedAtUtc
);

public sealed record PricingDetailsV2(decimal UnitPriceIdr, string Currency);

public sealed record AvailabilityV2(int StockQty, bool ReadyToShip);

public sealed record ProductResponseV2(
    int Id,
    string Sku,
    string Name,
    ProductCategory Category,
    PricingDetailsV2 Pricing,
    AvailabilityV2 Availability,
    string? Notes,
    DateTimeOffset CreatedAtUtc
);

public sealed record OffsetPageResponse<T>(
    IReadOnlyList<T> Items,
    int TotalCount,
    int Page,
    int PageSize,
    bool HasNextPage
);

public sealed record CursorPageResponse<T>(
    IReadOnlyList<T> Items,
    string? NextCursor,
    bool HasMore
);

public sealed record ApiErrorDto(string Error);

public static class ProductMapper
{
    public static ProductResponseV1 ToV1(ProductEntity entity) => new(
        entity.Id,
        entity.Sku,
        entity.Name,
        entity.Category,
        entity.UnitPriceIdr,
        entity.Notes,
        entity.CreatedAtUtc);

    public static ProductResponseV2 ToV2(ProductEntity entity) => new(
        entity.Id,
        entity.Sku,
        entity.Name,
        entity.Category,
        new PricingDetailsV2(entity.UnitPriceIdr, "IDR"),
        new AvailabilityV2(entity.StockQty, entity.StockQty > 0),
        entity.Notes,
        entity.CreatedAtUtc);
}
