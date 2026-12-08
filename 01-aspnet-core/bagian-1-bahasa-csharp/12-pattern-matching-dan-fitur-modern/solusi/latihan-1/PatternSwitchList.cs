// File: solusi/latihan-1/PatternSwitchList.cs
using System;

var s1 = KlasifikasiNilai([10, 25, 80]);
var s2 = KlasifikasiNilai([99]);
Console.WriteLine($"S1={s1} | S2={s2}");

static string KlasifikasiNilai(int[] angka) => angka switch
{
    [] => "KOSONG",
    [var tunggal] when tunggal >= 90 => $"PRIMA:{tunggal}",
    [var awal, .., var akhir] when akhir is >= 50 and <= 100 => $"RENTANG:{awal}..{akhir}",
    _ => "LAIN",
};
