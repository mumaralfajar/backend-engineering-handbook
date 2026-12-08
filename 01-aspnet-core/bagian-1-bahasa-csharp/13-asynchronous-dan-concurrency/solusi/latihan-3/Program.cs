using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Channels;
using System.Threading.Tasks;

var list = new List<int>();
await foreach (int n in ProduksiAngkaAsync())
{
    list.Add(n);
}
Console.WriteLine($"Stream={string.Join('-', list)}");

static async IAsyncEnumerable<int> ProduksiAngkaAsync([EnumeratorCancellation] CancellationToken ct = default)
{
    var ch = Channel.CreateUnbounded<int>();
    _ = Task.Run(async () =>
    {
        for (int i = 1; i <= 3; i++)
        {
            await ch.Writer.WriteAsync(i * 10, ct);
        }
        ch.Writer.Complete();
    }, ct);

    await foreach (int v in ch.Reader.ReadAllAsync(ct))
    {
        yield return v;
    }
}
