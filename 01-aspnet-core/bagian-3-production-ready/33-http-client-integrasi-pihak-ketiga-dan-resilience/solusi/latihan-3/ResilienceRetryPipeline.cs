int ExecuteWithRetry(Func<int, bool> action)
{
    for (int attempt = 1; attempt <= 3; attempt++)
    {
        if (action(attempt)) return attempt;
    }
    throw new Exception("Gagal setelah 3 percobaan");
}

int used = ExecuteWithRetry(attempt => attempt == 3);
if (used != 3) throw new Exception($"Harus berhasil di percobaan ke-3, aktual={used}");

Console.WriteLine("LULUS ResilienceRetryPipeline");
