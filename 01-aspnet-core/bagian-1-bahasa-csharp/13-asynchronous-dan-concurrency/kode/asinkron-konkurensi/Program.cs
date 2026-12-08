// File: asinkron-konkurensi/Program.cs
using Belajar.Asinkron.AsinkronKonkurensi;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Async & Concurrency C# ===");

// 1. Task.WhenAll (paralel non-blocking) & Task.WhenAny (mirror tercepat)
var tugasSmg = LayananKonkurensi.AmbilStokCabangAsync("Semarang", 15);
var tugasJpr = LayananKonkurensi.AmbilStokCabangAsync("Jepara", 15);
int[] hasilStok = await Task.WhenAll(tugasSmg, tugasJpr);

var cepat = await Task.WhenAny(
    Task.Delay(10).ContinueWith(_ => "MIRROR_UTAMA"),
    Task.Delay(80).ContinueWith(_ => "MIRROR_CADANGAN"));
Console.WriteLine($"WhenAllStok={hasilStok.Sum()} | WhenAnyTercepat={await cepat}");

// 2. ValueTask cache hit vs CancellationToken pembatalan kooperatif
int hargaHit = await LayananKonkurensi.AmbilTarifCepatAsync("KRS-01");
using var cts = new CancellationTokenSource();
cts.Cancel();
bool dibatalkan = false;
try
{
    await LayananKonkurensi.AmbilStokCabangAsync("Semarang", 50, cts.Token);
}
catch (OperationCanceledException)
{
    dibatalkan = true;
}
Console.WriteLine($"ValueTaskCache={hargaHit} | CancelledCleanly={dibatalkan}");

// 3. Thread safety (20 task paralel)
var (cntInterlocked, cntLock, cntMap) = await LayananKonkurensi.UjiKonkurensiAmanAsync();
Console.WriteLine($"ThreadSafety: interlocked={cntInterlocked} | lock={cntLock} | dict={cntMap}");

// 4. Channel<T> + await foreach IAsyncEnumerable<T>
var terkumpul = new List<string>();
await foreach (string ev in LayananKonkurensi.AlirkanBatchEventAsync(["MASUK", "TERKIRIM", "LUNAS"]))
{
    terkumpul.Add(ev);
}
Console.WriteLine($"ChannelAsyncStream={string.Join(',', terkumpul)}");
