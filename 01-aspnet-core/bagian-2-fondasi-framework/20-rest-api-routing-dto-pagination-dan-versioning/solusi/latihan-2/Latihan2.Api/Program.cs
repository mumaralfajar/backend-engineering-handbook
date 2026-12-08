using System.Text.Json;
using System.Text.Json.Serialization;

namespace Latihan2.Api;

public enum WoodGrade { GradeA, GradeB }

public sealed record TimberBatchEntity(
    int Id,
    string BatchCode,
    WoodGrade Grade,
    decimal MarketPriceIdr,
    decimal HppCostIdr,
    string InternalSupplierNotes,
    string? Remarks
);

public sealed record TimberBatchDto(
    int Id,
    string BatchCode,
    WoodGrade Grade,
    decimal MarketPriceIdr,
    string? Remarks
);

public static class TimberMapper
{
    public static JsonSerializerOptions ApiJsonOptions()
    {
        var opts = new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
        };
        opts.Converters.Add(new JsonStringEnumConverter());
        return opts;
    }

    public static TimberBatchDto ToPublicDto(TimberBatchEntity entity) => new(
        entity.Id,
        entity.BatchCode,
        entity.Grade,
        entity.MarketPriceIdr,
        entity.Remarks);
}
