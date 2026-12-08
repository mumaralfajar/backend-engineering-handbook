namespace Latihan4.Domain;

public static class DiskonGrosir
{
    public static decimal HitungTotal(int qty, decimal hargaSatuan)
    {
        if (qty <= 0 || hargaSatuan < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(qty), "Kuantitas minimal 1 dan harga non-negatif.");
        }

        decimal bruto = qty * hargaSatuan;
        decimal diskon = qty >= 10 ? 0.10m : 0m;
        return decimal.Round(bruto * (1m - diskon), 2, MidpointRounding.AwayFromZero);
    }
}
