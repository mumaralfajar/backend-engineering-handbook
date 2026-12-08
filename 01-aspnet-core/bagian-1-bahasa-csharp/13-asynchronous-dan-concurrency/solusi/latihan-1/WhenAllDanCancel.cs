// File: solusi/latihan-1/WhenAllDanCancel.cs
using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

var semua = await Task.WhenAll(TugasAsync("A", 10), TugasAsync("B", 10));
using var cts = new CancellationTokenSource();
cts.Cancel();
bool terbatalkan = false;
try
{
    await Task.Delay(50, cts.Token);
}
catch (OperationCanceledException)
{
    terbatalkan = true;
}
Console.WriteLine($"WhenAll={string.Join('+', semua)} | Cancel={terbatalkan}");

static async Task<string> TugasAsync(string nama, int ms)
{
    await Task.Delay(ms);
    return nama;
}
