// File: src/Belajar.DataAccessApi/Queries/StockCardQueries.cs
using System.Text.Json.Serialization;
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Domain;
using Microsoft.EntityFrameworkCore;

namespace Belajar.DataAccessApi.Queries;

public sealed record StockCardEntry(
    DateTimeOffset OccurredAtUtc,
    // Diproyeksikan sebagai enum, lalu ditulis sebagai nama di JSON. ToString() di dalam Select
    // diterjemahkan menjadi CAST(... AS nvarchar(max)) di SQL.
    [property: JsonConverter(typeof(JsonStringEnumConverter<StockMovementType>))]
    StockMovementType MovementType,
    decimal Quantity,
    string SourceDocument);

public static class StockCardQueries
{
    private static readonly TimeZoneInfo Jakarta = TimeZoneInfo.FindSystemTimeZoneById("Asia/Jakarta");

    // Tanggal bisnis (WIB) diubah menjadi rentang UTC setengah terbuka: [awal, akhir).
    public static (DateTimeOffset FromUtc, DateTimeOffset ToUtcExclusive) ToUtcRange(DateOnly from, DateOnly to) =>
        (StartOfDayUtc(from), StartOfDayUtc(to.AddDays(1)));

    public static DateOnly Today(TimeProvider clock) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), Jakarta).DateTime);

    public static IQueryable<StockCardEntry> Entries(
        ErpDbContext db,
        Guid itemId,
        Guid warehouseId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtcExclusive,
        int limit) =>
        db.StockMovements
            .AsNoTracking()
            // Kolom dibiarkan apa adanya di sisi kiri perbandingan, sehingga bisa di-seek lewat index.
            .Where(m => m.ItemId == itemId
                && m.WarehouseId == warehouseId
                && m.OccurredAtUtc >= fromUtc
                && m.OccurredAtUtc < toUtcExclusive)
            .OrderByDescending(m => m.OccurredAtUtc).ThenByDescending(m => m.Id)
            .Take(limit)
            .Select(m => new StockCardEntry(m.OccurredAtUtc, m.MovementType, m.Quantity, m.SourceDocument));

    private static DateTimeOffset StartOfDayUtc(DateOnly date)
    {
        var local = date.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, Jakarta.GetUtcOffset(local)).ToUniversalTime();
    }
}
