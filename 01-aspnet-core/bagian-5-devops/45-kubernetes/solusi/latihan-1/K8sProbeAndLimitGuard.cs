using System.Diagnostics;

Debug.Assert(IsValid("/health/live", "/health/ready", true));
Debug.Assert(!IsValid("/health", "/health", false));
Console.WriteLine("LULUS: K8sProbeAndLimitGuard");

static bool IsValid(string live, string ready, bool hasLimits)
    => live == "/health/live" && ready == "/health/ready" && hasLimits;
