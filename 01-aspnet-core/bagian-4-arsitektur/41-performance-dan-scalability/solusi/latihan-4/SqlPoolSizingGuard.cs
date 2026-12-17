using System.Diagnostics;

Debug.Assert(ValidatePoolSize(4, 16));
Debug.Assert(!ValidatePoolSize(4, 250));
Console.WriteLine("LULUS: SqlPoolSizingGuard");

static bool ValidatePoolSize(int cpuCores, int configuredMaxPool)
{
    int recommendedMax = Math.Min(Math.Max(10, cpuCores * 4), 40);
    return configuredMaxPool > 0 && configuredMaxPool <= recommendedMax;
}
