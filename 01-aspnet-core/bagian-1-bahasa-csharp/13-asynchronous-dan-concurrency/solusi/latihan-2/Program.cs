using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

var kunci = new Lock();
int amanLock = 0;
int amanInterlocked = 0;
var kamus = new ConcurrentDictionary<string, int>();

await Task.WhenAll(Enumerable.Range(0, 50).Select(_ => Task.Run(() =>
{
    Interlocked.Increment(ref amanInterlocked);
    lock (kunci)
    {
        amanLock++;
    }
    kamus.AddOrUpdate("HIT", 1, (_, v) => v + 1);
})));

Console.WriteLine($"Lock={amanLock} | Interlocked={amanInterlocked} | Dict={kamus["HIT"]}");
