using System.Diagnostics;

double[] samples = [10, 20, 25, 40, 55, 70, 85, 100, 120, 145];
double p95 = Percentile(samples, 95);
Debug.Assert(p95 <= 150.0);
Console.WriteLine("LULUS: PercentileSlaCalculator");

static double Percentile(double[] samplesMs, int p)
{
    double[] sorted = samplesMs.OrderBy(x => x).ToArray();
    int idx = (int)Math.Ceiling((p / 100.0) * sorted.Length) - 1;
    return sorted[Math.Clamp(idx, 0, sorted.Length - 1)];
}
