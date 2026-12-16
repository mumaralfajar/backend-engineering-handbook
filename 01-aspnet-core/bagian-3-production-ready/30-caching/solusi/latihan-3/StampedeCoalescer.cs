using System.Collections.Concurrent;

var inFlight = new ConcurrentDictionary<string, Task<string>>();
int loadCount = 0;

Task<string> GetCoalesced(string key) => inFlight.GetOrAdd(key, async _ =>
{
    await Task.Delay(20);
    Interlocked.Increment(ref loadCount);
    return "MM-160-DATA";
});

await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => GetCoalesced("MM-160")));
if (loadCount != 1) throw new Exception($"Loader harus terpanggil 1 kali, aktual={loadCount}");

Console.WriteLine("LULUS StampedeCoalescer");
