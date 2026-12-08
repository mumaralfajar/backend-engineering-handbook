using Xunit;

namespace Solusi.Latihan1;

public static class DiskonTier
{
    public static decimal HitungPersen(decimal totalBelanja) => totalBelanja switch
    {
        < 0m => throw new ArgumentOutOfRangeException(nameof(totalBelanja)),
        >= 10_000_000m => 15m,
        >= 5_000_000m => 10m,
        _ => 0m
    };
}

public sealed class DiskonTierTests
{
    [Theory]
    [InlineData(1_000_000, 0)]
    [InlineData(5_000_000, 10)]
    [InlineData(12_000_000, 15)]
    public void HitungPersen_MenentukanPersenSesuaiTier(decimal belanja, decimal harapan)
    {
        // Arrange & Act
        decimal persen = DiskonTier.HitungPersen(belanja);

        // Assert
        Assert.Equal(harapan, persen);
    }

    [Fact]
    public void HitungPersen_NominalNegatif_MelemparException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => DiskonTier.HitungPersen(-100m));
    }
}
