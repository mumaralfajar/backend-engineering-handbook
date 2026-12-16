using System.Diagnostics;

static int ComputeBackoffMs(int attempt, int baseMs = 50, int maxMs = 1000) =>
    Math.Min(maxMs, baseMs * (1 << Math.Max(0, attempt - 1)));

Debug.Assert(ComputeBackoffMs(1) == 50);
Debug.Assert(ComputeBackoffMs(2) == 100);
Debug.Assert(ComputeBackoffMs(6) == 1000);
Console.WriteLine("Latihan 4 OK");
