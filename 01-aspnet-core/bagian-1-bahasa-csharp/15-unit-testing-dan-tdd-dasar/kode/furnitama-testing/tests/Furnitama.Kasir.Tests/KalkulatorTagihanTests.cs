// File: furnitama-testing/tests/Furnitama.Kasir.Tests/KalkulatorTagihanTests.cs
using Furnitama.Kasir;
using NSubstitute;
using Xunit;

namespace Furnitama.Kasir.Tests;

internal sealed class FakeKatalogMemori(IReadOnlyDictionary<string, decimal> promo) : IKatalogDiskon
{
    public decimal AmbilPersenDiskon(string kodePromo)
        => promo.GetValueOrDefault(kodePromo, 0m);
}

internal sealed class FakeJamTetap(DateTimeOffset waktuUtc) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => waktuUtc;
}

public sealed class KalkulatorTagihanTests
{
    private static readonly FakeJamTetap JamOperasionalSiang =
        new(new DateTimeOffset(2026, 6, 1, 5, 0, 0, TimeSpan.Zero)); // 12:00 WIB

    [Fact]
    public void HitungTotalAkhir_PromoValid_MengirimStrukSekaliViaMock()
    {
        // Arrange
        IKatalogDiskon stubKatalog = Substitute.For<IKatalogDiskon>();
        stubKatalog.AmbilPersenDiskon("JATI10").Returns(10m);
        INotifikasiPesanan mockNotif = Substitute.For<INotifikasiPesanan>();
        var sut = new KalkulatorTagihan(stubKatalog, mockNotif, JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-01", "CUST-77", "JATI10", 2_000_000m, KirimNotif: true);

        // Act
        decimal total = sut.HitungTotalAkhir(pesanan);

        // Assert
        Assert.Equal(1_800_000m, total);
        mockNotif.Received(1).KirimStruk("CUST-77", 1_800_000m);
    }

    [Theory]
    [InlineData("HEMAT5", 1_000_000, 950_000)]
    [InlineData("TIDAK_ADA", 1_000_000, 1_000_000)]
    [InlineData("VIP20", 5_000_000, 4_000_000)]
    public void HitungTotalAkhir_PakaiFakeKatalog_SesuaiAturanPromo(
        string kodePromo,
        decimal subtotal,
        decimal harapanTotal)
    {
        // Arrange
        var fakeKatalog = new FakeKatalogMemori(new Dictionary<string, decimal>
        {
            ["HEMAT5"] = 5m,
            ["VIP20"] = 20m
        });
        INotifikasiPesanan mockNotif = Substitute.For<INotifikasiPesanan>();
        var sut = new KalkulatorTagihan(fakeKatalog, mockNotif, JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-02", "CUST-88", kodePromo, subtotal, KirimNotif: false);

        // Act
        decimal total = sut.HitungTotalAkhir(pesanan);

        // Assert
        Assert.Equal(harapanTotal, total);
        mockNotif.DidNotReceiveWithAnyArgs().KirimStruk(default!, default);
    }

    [Fact]
    public void HitungTotalAkhir_DiLuarJamOperasional_MelemparInvalidOperationException()
    {
        // Arrange
        var jamMalam = new FakeJamTetap(new DateTimeOffset(2026, 6, 1, 16, 0, 0, TimeSpan.Zero)); // 23:00 WIB
        var sut = new KalkulatorTagihan(
            Substitute.For<IKatalogDiskon>(),
            Substitute.For<INotifikasiPesanan>(),
            jamMalam);
        var pesanan = new PesananKasir("PO-03", "CUST-99", "NONE", 500_000m, KirimNotif: true);

        // Act & Assert
        Assert.Throws<InvalidOperationException>(() => sut.HitungTotalAkhir(pesanan));
    }

    [Fact]
    public void HitungTotalAkhir_SubtotalNegatif_MelemparArgumentOutOfRangeException()
    {
        // Arrange
        var sut = new KalkulatorTagihan(
            Substitute.For<IKatalogDiskon>(),
            Substitute.For<INotifikasiPesanan>(),
            JamOperasionalSiang);
        var pesanan = new PesananKasir("PO-04", "CUST-99", "NONE", -500m, KirimNotif: false);

        // Act & Assert
        Assert.Throws<ArgumentOutOfRangeException>(() => sut.HitungTotalAkhir(pesanan));
    }
}
