using System;

internal sealed record GudangMetric(string Nama, int Stok, int Kapasitas);

internal static class EkstensiMetric
{
    extension(GudangMetric m)
    {
        public bool HampirPenuh => m.Stok * 100 >= m.Kapasitas * 80;
        public string Ringkasan() => $"{m.Nama}:{m.Stok}/{m.Kapasitas}";
    }
}

internal static class Program
{
    private static void Main()
    {
        var g = new GudangMetric("Semarang", 85, 100);
        Console.WriteLine($"{g.Ringkasan()} | Penuh={g.HampirPenuh}");
    }
}
