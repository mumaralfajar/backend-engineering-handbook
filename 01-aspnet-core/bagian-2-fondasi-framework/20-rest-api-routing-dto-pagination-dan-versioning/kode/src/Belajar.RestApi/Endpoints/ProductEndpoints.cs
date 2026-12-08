// File: src/Belajar.RestApi/Endpoints/ProductEndpoints.cs
using Asp.Versioning;
using Belajar.RestApi.Contracts;
using Belajar.RestApi.Domain;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.RestApi.Endpoints;

public static class ProductEndpoints
{
    public static IEndpointRouteBuilder MapProductEndpoints(this IEndpointRouteBuilder app)
    {
        var versioned = app.NewVersionedApi("Products");

        var v1Group = versioned.MapGroup("/api/v{version:apiVersion}/products")
            .HasApiVersion(new ApiVersion(1, 0));

        v1Group.MapGet("/", ListV1);
        v1Group.MapGet("/cursor", ListCursorV1);
        v1Group.MapGet("/{id:int:min(1)}", GetByIdV1);
        v1Group.MapPost("/", CreateV1);

        var v2Group = versioned.MapGroup("/api/v{version:apiVersion}/products")
            .HasApiVersion(new ApiVersion(2, 0));

        v2Group.MapGet("/", ListV2);
        v2Group.MapGet("/{id:int:min(1)}", GetByIdV2);

        return app;
    }

    private static Results<Ok<OffsetPageResponse<ProductResponseV1>>, BadRequest<ApiErrorDto>> ListV1(
        [AsParameters] ProductOffsetQuery query,
        ProductCatalog catalog)
    {
        if (!ProductCatalog.IsValidSort(query.Sort))
        {
            return TypedResults.BadRequest(new ApiErrorDto($"Sort tidak dikenal: {query.Sort}"));
        }

        var page = catalog.QueryOffset(
            query.Page,
            query.PageSize,
            query.Category,
            query.MinPriceIdr,
            query.Sort);

        return TypedResults.Ok(new OffsetPageResponse<ProductResponseV1>(
            page.Items.Select(ProductMapper.ToV1).ToList(),
            page.TotalCount,
            page.Page,
            page.PageSize,
            page.HasNextPage));
    }

    private static Results<Ok<CursorPageResponse<ProductResponseV1>>, BadRequest<ApiErrorDto>> ListCursorV1(
        [AsParameters] ProductCursorQuery query,
        ProductCatalog catalog)
    {
        var slice = catalog.QueryCursor(query.Cursor, query.Limit, query.Category, out var invalidCursor);
        if (invalidCursor)
        {
            return TypedResults.BadRequest(new ApiErrorDto("Format cursor tidak valid."));
        }

        return TypedResults.Ok(new CursorPageResponse<ProductResponseV1>(
            slice.Items.Select(ProductMapper.ToV1).ToList(),
            slice.NextCursor,
            slice.HasMore));
    }

    private static Results<Ok<ProductResponseV1>, NotFound> GetByIdV1(
        [FromRoute] int id,
        ProductCatalog catalog)
    {
        var found = catalog.FindById(id);
        return found is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(ProductMapper.ToV1(found));
    }

    private static Results<Created<ProductResponseV1>, BadRequest<ApiErrorDto>> CreateV1(
        [FromBody] CreateProductRequest request,
        ProductCatalog catalog,
        TimeProvider timeProvider)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || request.UnitPriceIdr <= 0m)
        {
            return TypedResults.BadRequest(new ApiErrorDto("Nama wajib diisi dan UnitPriceIdr harus > 0."));
        }

        var created = catalog.Create(
            request.Sku,
            request.Name,
            request.Category,
            request.UnitPriceIdr,
            request.HppCostIdr,
            request.StockQty,
            request.Notes,
            timeProvider.GetUtcNow());

        return TypedResults.Created($"/api/v1/products/{created.Id}", ProductMapper.ToV1(created));
    }

    private static Results<Ok<OffsetPageResponse<ProductResponseV2>>, BadRequest<ApiErrorDto>> ListV2(
        [AsParameters] ProductOffsetQuery query,
        ProductCatalog catalog)
    {
        if (!ProductCatalog.IsValidSort(query.Sort))
        {
            return TypedResults.BadRequest(new ApiErrorDto($"Sort tidak dikenal: {query.Sort}"));
        }

        var page = catalog.QueryOffset(
            query.Page,
            query.PageSize,
            query.Category,
            query.MinPriceIdr,
            query.Sort);

        return TypedResults.Ok(new OffsetPageResponse<ProductResponseV2>(
            page.Items.Select(ProductMapper.ToV2).ToList(),
            page.TotalCount,
            page.Page,
            page.PageSize,
            page.HasNextPage));
    }

    private static Results<Ok<ProductResponseV2>, NotFound> GetByIdV2(
        [FromRoute] int id,
        ProductCatalog catalog)
    {
        var found = catalog.FindById(id);
        return found is null
            ? TypedResults.NotFound()
            : TypedResults.Ok(ProductMapper.ToV2(found));
    }
}
