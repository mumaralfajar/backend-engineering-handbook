using System.Diagnostics;

Debug.Assert(Passes(82.0));
Debug.Assert(!Passes(79.5));
Console.WriteLine("LULUS: DomainCoverageGate");

static bool Passes(double pct) => pct >= 80.0;
