using Xunit;

namespace Solusi.Latihan3;

public static class KalkulatorCicilan
{
    public static decimal HitungAngsuranBulanan(decimal pokok, int tenorBulan)
    {
        if (pokok <= 0m || tenorBulan <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(tenorBulan), "Pokok dan tenor harus lebih dari nol.");
        }

        decimal bungaPersen = tenorBulan > 6 ? 0.05m : 0m;
        decimal total = pokok * (1m + bungaPersen);
        return decimal.Round(total / tenorBulan, 2, MidpointRounding.AwayFromZero);
    }
}

public sealed class KalkulatorCicilanTests
{
    [Theory]
    [InlineData(6_000_000, 6, 1_000_000.00)]
    [InlineData(12_000_000, 12, 1_050_000.00)]
    public void HitungAngsuranBulanan_SesuaiTenorBunga(
        decimal pokok,
        int tenor,
        decimal harapanPerBulan)
    {
        decimal cicilan = KalkulatorCicilan.HitungAngsuranBulanan(pokok, tenor);
        Assert.Equal(harapanPerBulan, cicilan);
    }

    [Fact]
    public void HitungAngsuranBulanan_TenorNol_MelemparArgumentOutOfRangeException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => KalkulatorCicilan.HitungAngsuranBulanan(1_000_000m, 0));
    }
}
