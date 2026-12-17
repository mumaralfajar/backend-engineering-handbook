using System.Diagnostics;

Debug.Assert(!ShouldFail("Moderate", false));
Debug.Assert(ShouldFail("High", false));
Debug.Assert(!ShouldFail("Critical", true));
Console.WriteLine("LULUS: NuGetAuditPolicy");

static bool ShouldFail(string severity, bool hasWaiver)
    => (severity is "High" or "Critical") && !hasWaiver;
