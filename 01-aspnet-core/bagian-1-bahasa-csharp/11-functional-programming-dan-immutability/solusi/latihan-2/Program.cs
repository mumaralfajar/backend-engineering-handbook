using System;
using System.Collections.Generic;
using System.Linq;

internal static class EkstensiAngka
{
    public static IEnumerable<int> LebihDari(this IEnumerable<int> src, int batas) =>
        src.Where(x => x > batas);
}

internal static class Program
{
    private static void Main()
    {
        var daftar = new List<int> { 5, 12, 3 };
        int counter = 0;
        var q = daftar.LebihDari(10).Select(x =>
        {
            counter++;
            return x * 2;
        });

        int sebelum = counter;
        daftar.Add(20);
        var hasil = q.ToList();
        Console.WriteLine($"Sebelum={sebelum} | SesudahHit={counter} | Items={string.Join(',', hasil)}");
    }
}
