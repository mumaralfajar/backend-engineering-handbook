using System;
using System.Threading;
using System.Threading.Tasks;

if (args.Length < 1 || !int.TryParse(args[0], out int batasMs) || batasMs <= 0)
{
    Console.Error.WriteLine("BATAS_INVALID");
    return 2;
}

using var cts = new CancellationTokenSource(batasMs);
try
{
    int[] res = await Task.WhenAll(KerjaAsync(30, cts.Token), KerjaAsync(30, cts.Token));
    Console.WriteLine($"BATCH_SELESAI count={res.Length}");
    return 0;
}
catch (OperationCanceledException)
{
    Console.Error.WriteLine("BATCH_TIMEOUT_DIBATALKAN");
    return 2;
}

static async Task<int> KerjaAsync(int durasiMs, CancellationToken ct)
{
    await Task.Delay(durasiMs, ct);
    return 1;
}
