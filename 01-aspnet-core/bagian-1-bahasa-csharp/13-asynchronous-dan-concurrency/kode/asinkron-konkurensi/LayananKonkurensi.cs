// File: asinkron-konkurensi/LayananKonkurensi.cs
using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Threading.Channels;

namespace Belajar.Asinkron.AsinkronKonkurensi;

public static class LayananKonkurensi
{
    private static readonly ConcurrentDictionary<string, int> CacheTarif = new(StringComparer.OrdinalIgnoreCase)
    {
        ["KRS-01"] = 1_500_000,
    };

    // 1. Async/await dasar + ValueTask untuk jalur cepat (cache hit sinkron tanpa alokasi Task)
    public static async Task<int> AmbilStokCabangAsync(
        string cabang,
        int jedaMs,
        CancellationToken ct = default)
    {
        await Task.Delay(jedaMs, ct).ConfigureAwait(false);
        return cabang switch
        {
            "Semarang" => 42,
            "Jepara" => 35,
            _ => 10,
        };
    }

    public static ValueTask<int> AmbilTarifCepatAsync(string sku, CancellationToken ct = default)
    {
        if (CacheTarif.TryGetValue(sku, out int harga))
        {
            // Selesai langsung tanpa mengalokasikan objek Task di heap
            return ValueTask.FromResult(harga);
        }
        return new ValueTask<int>(AmbilDariSumberLuarAsync(sku, ct));
    }

    private static async Task<int> AmbilDariSumberLuarAsync(string sku, CancellationToken ct)
    {
        await Task.Delay(10, ct).ConfigureAwait(false);
        int hargaBaru = sku.Length * 100_000;
        CacheTarif[sku] = hargaBaru;
        return hargaBaru;
    }

    // 2. Thread safety: System.Threading.Lock (.NET 9-10), Interlocked, ConcurrentDictionary
    public static async Task<(int TotalInterlocked, int NilaiLock, int PetaSku)> UjiKonkurensiAmanAsync()
    {
        int penghitungInterlocked = 0;
        int penghitungLock = 0;
        Lock kunciEksklusif = new();
        var rekapPerCabang = new ConcurrentDictionary<string, int>();

        Task[] pekerja = Enumerable.Range(0, 20).Select(_ => Task.Run(() =>
        {
            Interlocked.Increment(ref penghitungInterlocked);
            lock (kunciEksklusif)
            {
                penghitungLock++;
            }
            rekapPerCabang.AddOrUpdate("SMG", 1, (_, lama) => lama + 1);
        })).ToArray();

        await Task.WhenAll(pekerja).ConfigureAwait(false);
        return (penghitungInterlocked, penghitungLock, rekapPerCabang["SMG"]);
    }

    // 3. Producer-Consumer bounded Channel<T> + IAsyncEnumerable<T>
    public static async IAsyncEnumerable<string> AlirkanBatchEventAsync(
        IReadOnlyList<string> daftarEvent,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        var channel = Channel.CreateBounded<string>(new BoundedChannelOptions(4)
        {
            SingleWriter = true,
            SingleReader = true,
            FullMode = BoundedChannelFullMode.Wait,
        });

        Task produsen = Task.Run(async () =>
        {
            try
            {
                foreach (string ev in daftarEvent)
                {
                    await channel.Writer.WriteAsync($"EV:{ev}", ct).ConfigureAwait(false);
                }
                channel.Writer.Complete();
            }
            catch (Exception ex)
            {
                channel.Writer.TryComplete(ex);
            }
        }, ct);

        await foreach (string item in channel.Reader.ReadAllAsync(ct).ConfigureAwait(false))
        {
            yield return item;
        }

        await produsen.ConfigureAwait(false);
    }
}
