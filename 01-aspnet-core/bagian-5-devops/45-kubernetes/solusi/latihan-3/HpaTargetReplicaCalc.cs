using System.Diagnostics;

Debug.Assert(ComputeTarget(2, 140.0, 70.0, 2, 8) == 4);
Debug.Assert(ComputeTarget(6, 200.0, 70.0, 2, 8) == 8);
Console.WriteLine("LULUS: HpaTargetReplicaCalc");

static int ComputeTarget(int current, double cpuPct, double targetPct, int min, int max)
    => Math.Clamp((int)Math.Ceiling(current * (cpuPct / targetPct)), min, max);
