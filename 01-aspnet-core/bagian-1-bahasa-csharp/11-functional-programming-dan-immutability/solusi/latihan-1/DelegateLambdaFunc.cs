// File: solusi/latihan-1/DelegateLambdaFunc.cs
using System;

AturanPajak aturanPpn = dpp => dpp * 0.11m;
Func<decimal, decimal> tambahOngkir = x => x + 50_000m;
decimal hasil = HitungTotal(1_000_000m, aturanPpn, tambahOngkir);
Console.WriteLine($"PpnPlusOngkir={hasil:F0}");

static decimal HitungTotal(decimal dpp, AturanPajak hitungPajak, Func<decimal, decimal> lanjutkan) =>
    lanjutkan(dpp + hitungPajak(dpp));

public delegate decimal AturanPajak(decimal dasarPengenaan);
