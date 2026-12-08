using NSubstitute;
using Xunit;

namespace Solusi.Latihan2;

public interface IKursPajak
{
    decimal AmbilTarifPpn();
}

public interface IAuditGateway
{
    void CatatCheckout(string kodeOrder, decimal grandTotal);
}

public sealed class ProsesCheckout(IKursPajak kursPajak, IAuditGateway audit)
{
    public decimal Finalisasi(string kodeOrder, decimal subtotal)
    {
        decimal ppn = subtotal * kursPajak.AmbilTarifPpn();
        decimal grandTotal = subtotal + ppn;
        audit.CatatCheckout(kodeOrder, grandTotal);
        return grandTotal;
    }
}

public sealed class CheckoutNotifTests
{
    [Fact]
    public void Finalisasi_MemakaiStubDanMemverifikasiMockAudit()
    {
        // Arrange
        var stubPajak = Substitute.For<IKursPajak>();
        stubPajak.AmbilTarifPpn().Returns(0.11m);
        var mockAudit = Substitute.For<IAuditGateway>();
        var sut = new ProsesCheckout(stubPajak, mockAudit);

        // Act
        decimal hasil = sut.Finalisasi("ORD-01", 1_000_000m);

        // Assert
        Assert.Equal(1_110_000m, hasil);
        mockAudit.Received(1).CatatCheckout("ORD-01", 1_110_000m);
    }
}
