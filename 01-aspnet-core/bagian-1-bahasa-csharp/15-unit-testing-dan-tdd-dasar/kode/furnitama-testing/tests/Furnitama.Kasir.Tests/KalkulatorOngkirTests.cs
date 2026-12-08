// File: furnitama-testing/tests/Furnitama.Kasir.Tests/KalkulatorOngkirTests.cs
using Furnitama.Kasir;
using Xunit;

namespace Furnitama.Kasir.Tests;

public sealed class KalkulatorOngkirTests
{
    [Theory]
    [InlineData(1_000_000, false, 150_000)]
    [InlineData(1_000_000, true, 225_000)]
    [InlineData(5_000_000, false, 0)]
    [InlineData(7_500_000, true, 0)]
    public void Hitung_MenentukanTarifOngkirDanAmbangGratis(
        decimal subtotal,
        bool luarJawa,
        decimal harapanOngkir)
    {
        // Arrange & Act
        decimal ongkir = KalkulatorOngkir.Hitung(subtotal, luarJawa);

        // Assert
        Assert.Equal(harapanOngkir, ongkir);
    }

    [Fact]
    public void Hitung_SubtotalNegatif_MelemparArgumentOutOfRangeException()
    {
        // Act & Assert
        Assert.Throws<ArgumentOutOfRangeException>(() => KalkulatorOngkir.Hitung(-1m, false));
    }
}
