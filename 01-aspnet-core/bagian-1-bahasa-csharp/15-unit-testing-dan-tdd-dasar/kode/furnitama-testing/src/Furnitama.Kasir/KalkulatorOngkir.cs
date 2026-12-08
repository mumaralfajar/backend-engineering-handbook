// File: furnitama-testing/src/Furnitama.Kasir/KalkulatorOngkir.cs
namespace Furnitama.Kasir;

public static class KalkulatorOngkir
{
    private const decimal AmbangGratisOngkir = 5_000_000m;
    private const decimal TarifDasarJawa = 150_000m;
    private const decimal TambahanLuarJawa = 75_000m;

    public static decimal Hitung(decimal subtotal, bool luarJawa)
    {
        if (subtotal < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(subtotal), "Subtotal tidak boleh negatif.");
        }

        if (subtotal >= AmbangGratisOngkir)
        {
            return 0m;
        }

        return luarJawa ? TarifDasarJawa + TambahanLuarJawa : TarifDasarJawa;
    }
}
