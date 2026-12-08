using System;

public record FurniturDasar(string Nama);
public sealed record KursiErgonomis(string Nama, bool SandaranKepala) : FurniturDasar(Nama);

public interface ISumberStok<out T>
{
    T BacaSampel();
}

public interface IAuditorStok<in T>
{
    string Audit(T item);
}

public sealed class SumberKursi(KursiErgonomis kursi) : ISumberStok<KursiErgonomis>
{
    public KursiErgonomis BacaSampel() => kursi;
}

public sealed class AuditorFurnitur : IAuditorStok<FurniturDasar>
{
    public string Audit(FurniturDasar item) => $"AUDIT_OK:{item.Nama}";
}

internal static class Program
{
    private static void Main()
    {
        var k = new KursiErgonomis("Kursi Direktur Jati", true);
        ISumberStok<FurniturDasar> sumberUmum = new SumberKursi(k);
        IAuditorStok<KursiErgonomis> auditorSpesifik = new AuditorFurnitur();
        Console.WriteLine($"Covariant={sumberUmum.BacaSampel().Nama} | Contravariant={auditorSpesifik.Audit(k)}");
    }
}
