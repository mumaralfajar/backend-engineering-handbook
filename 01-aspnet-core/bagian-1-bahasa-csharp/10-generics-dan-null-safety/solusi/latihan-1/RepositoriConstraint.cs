// File: solusi/latihan-1/RepositoriConstraint.cs
using System;
using System.Collections.Generic;

var cache = new GudangCache<string, LemariJati>();
cache.Simpan("LMR-01", new LemariJati("LMR-01", 8));
var ada = cache.AmbilAtauCadangan("LMR-01", () => new LemariJati("KOSONG", 0));
var cadangan = cache.AmbilAtauCadangan("LMR-99", () => new LemariJati("KOSONG", 0));
Console.WriteLine($"Ada={ada.Sku}:{ada.Stok} | Cadangan={cadangan.Sku}");

public interface IItemGudang
{
    string Sku { get; }
}

public sealed record LemariJati(string Sku, int Stok) : IItemGudang;

public sealed class GudangCache<TKey, TVal>
    where TKey : notnull
    where TVal : class, IItemGudang
{
    private readonly Dictionary<TKey, TVal> _data = [];

    public void Simpan(TKey kunci, TVal nilai) => _data[kunci] = nilai;

    public TVal AmbilAtauCadangan(TKey kunci, Func<TVal> pembuatCadangan) =>
        _data.TryGetValue(kunci, out var nilai) ? nilai : pembuatCadangan();
}
