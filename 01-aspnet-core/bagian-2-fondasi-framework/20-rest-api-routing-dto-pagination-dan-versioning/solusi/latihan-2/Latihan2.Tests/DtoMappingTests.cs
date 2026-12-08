using System.Text.Json;
using Latihan2.Api;
using Xunit;

namespace Latihan2.Tests;

public sealed class DtoMappingTests
{
    [Fact]
    public void ToPublicDto_MenyembunyikanHppDanNullRemarksSertaSerializeEnumString()
    {
        var entity = new TimberBatchEntity(
            12,
            "JTI-2026-01",
            WoodGrade.GradeA,
            4500000m,
            2900000m,
            "Kontrak rahasia perhutani",
            null);

        var dto = TimberMapper.ToPublicDto(entity);
        var json = JsonSerializer.Serialize(dto, TimberMapper.ApiJsonOptions());

        Assert.DoesNotContain("hppCostIdr", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("internalSupplierNotes", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("remarks", json, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("\"grade\":\"GradeA\"", json, StringComparison.Ordinal);
        Assert.Contains("4500000", json, StringComparison.Ordinal);
    }
}
