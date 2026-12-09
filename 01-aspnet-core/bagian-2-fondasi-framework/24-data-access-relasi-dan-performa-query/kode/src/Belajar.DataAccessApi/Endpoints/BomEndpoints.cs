// File: src/Belajar.DataAccessApi/Endpoints/BomEndpoints.cs
using Belajar.DataAccessApi.Data;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Endpoints;

public sealed record BomComponentDto(
    string ComponentCode, string ComponentName, string UomCode, decimal QuantityPer, decimal ScrapFactor);

public sealed record BomDetail(string ParentCode, int Version, IReadOnlyList<BomComponentDto> Components);

public static class BomEndpoints
{
    public static void MapBomEndpoints(this WebApplication app)
    {
        app.MapGet("/api/v1/items/{code}/bom", async Task<IResult> (
            string code, ErpDbContext db, CancellationToken ct) =>
        {
            var itemCode = RequestParsing.Code(code);
            var bom = await db.Boms
                .AsNoTracking()
                .Where(b => b.ParentItem.Code == itemCode && b.IsActive)
                .OrderByDescending(b => b.Version)
                .Select(b => new BomDetail(
                    b.ParentItem.Code,
                    b.Version,
                    b.Lines
                        .OrderBy(l => l.ComponentItem.Code)
                        .Select(l => new BomComponentDto(
                            l.ComponentItem.Code,
                            l.ComponentItem.Name,
                            l.ComponentItem.BaseUomCode,
                            l.QuantityPer,
                            l.ScrapFactor))
                        .ToList()))
                .FirstOrDefaultAsync(ct);

            return bom is null ? TypedResults.NotFound() : TypedResults.Ok(bom);
        });
    }
}
