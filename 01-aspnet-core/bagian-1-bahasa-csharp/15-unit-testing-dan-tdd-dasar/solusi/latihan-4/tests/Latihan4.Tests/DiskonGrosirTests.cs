using Latihan4.Domain;
using Xunit;

namespace Latihan4.Tests;

public sealed class DiskonGrosirTests
{
    [Theory]
    [InlineData(2, 500_000, 1_000_000)]
    [InlineData(10, 500_000, 4_500_000)]
    public void HitungTotal_MenerapkanPotonganGrosir(int qty, decimal harga, decimal harapan)
    {
        Assert.Equal(harapan, DiskonGrosir.HitungTotal(qty, harga));
    }

    [Fact]
    public void HitungTotal_KuantitasNol_MelemparException()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => DiskonGrosir.HitungTotal(0, 100_000m));
    }
}
