using System.Diagnostics;

using var gate = new SemaphoreSlim(16, 16);
int completed = 0;

var tasks = Enumerable.Range(0, 100).Select(async _ =>
{
    await gate.WaitAsync();
    try
    {
        await Task.Delay(1);
        Interlocked.Increment(ref completed);
    }
    finally
    {
        gate.Release();
    }
});

await Task.WhenAll(tasks);
Debug.Assert(completed == 100);
Console.WriteLine("LULUS: AsyncBackpressureRunner");
