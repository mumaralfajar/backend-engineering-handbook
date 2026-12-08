bool syncDisposed = false;
bool asyncDisposed = false;

{
    using SyncRes s = new(() => syncDisposed = true);
    s.Pakai();
}

await using (AsyncRes a = new(() => asyncDisposed = true))
{
    await a.PakaiAsync();
}

Console.WriteLine($"SyncDisposed={syncDisposed} | AsyncDisposed={asyncDisposed}");

sealed class SyncRes(Action onDispose) : IDisposable
{
    public void Pakai() {}
    public void Dispose() => onDispose();
}

sealed class AsyncRes(Action onDispose) : IAsyncDisposable
{
    public ValueTask PakaiAsync() => ValueTask.CompletedTask;
    public ValueTask DisposeAsync()
    {
        onDispose();
        return ValueTask.CompletedTask;
    }
}
