using System.Collections.Concurrent;
using System.Diagnostics;

namespace Belajar.PerfApi;

public sealed record ParsedBomLine(string FinishedSku, string ComponentSku, decimal Qty);
public sealed record AsyncBatchSummary(int Completed, double P50Ms, double P95Ms, double P99Ms, bool WithinSla);
public sealed record SqlPoolRecommendation(int CpuCores, int RecommendedMaxPoolSize, int HardCap);

public sealed class SpanBomParser
{
    public ParsedBomLine ParseLine(string line)
    {
        ReadOnlySpan<char> span = line.AsSpan().Trim();
        int firstSep = span.IndexOf('|');
        if (firstSep <= 0) throw new ArgumentException("Format BOM tidak valid");

        ReadOnlySpan<char> finishedSku = span[..firstSep];
        ReadOnlySpan<char> rest = span[(firstSep + 1)..];
        int secondSep = rest.IndexOf('|');
        if (secondSep <= 0) throw new ArgumentException("Format BOM tidak valid");

        ReadOnlySpan<char> componentSku = rest[..secondSep];
        ReadOnlySpan<char> qtySpan = rest[(secondSep + 1)..];
        if (!decimal.TryParse(qtySpan, out decimal qty) || qty <= 0m)
        {
            throw new ArgumentException("Kuantitas BOM harus angka positif");
        }

        return new ParsedBomLine(finishedSku.ToString(), componentSku.ToString(), qty);
    }
}

public sealed class AsyncBackpressureRunner
{
    public async Task<AsyncBatchSummary> RunBatchAsync(int taskCount, int maxConcurrency = 16)
    {
        using var gate = new SemaphoreSlim(maxConcurrency, maxConcurrency);
        var durationsMs = new ConcurrentBag<double>();

        var tasks = Enumerable.Range(0, taskCount).Select(async _ =>
        {
            await gate.WaitAsync();
            try
            {
                var sw = Stopwatch.StartNew();
                await Task.Delay(2);
                sw.Stop();
                durationsMs.Add(sw.Elapsed.TotalMilliseconds);
            }
            finally
            {
                gate.Release();
            }
        });

        await Task.WhenAll(tasks);

        double[] sorted = durationsMs.OrderBy(x => x).ToArray();
        double p50 = Percentile(sorted, 50);
        double p95 = Percentile(sorted, 95);
        double p99 = Percentile(sorted, 99);
        return new AsyncBatchSummary(sorted.Length, p50, p95, p99, p95 <= 150.0);
    }

    private static double Percentile(double[] sorted, int p)
    {
        if (sorted.Length == 0) return 0.0;
        int idx = (int)Math.Ceiling((p / 100.0) * sorted.Length) - 1;
        return sorted[Math.Clamp(idx, 0, sorted.Length - 1)];
    }
}

public sealed class SqlPoolAdvisor
{
    public SqlPoolRecommendation Recommend(int cpuCores)
    {
        int raw = Math.Max(10, cpuCores * 4);
        int capped = Math.Min(raw, 40);
        return new SqlPoolRecommendation(cpuCores, capped, 40);
    }
}
