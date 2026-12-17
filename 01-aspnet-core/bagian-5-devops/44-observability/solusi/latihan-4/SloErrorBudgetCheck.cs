using System.Diagnostics;

Debug.Assert(IsSloMet(99.7, 120.0));
Debug.Assert(!IsSloMet(99.1, 120.0));
Console.WriteLine("LULUS: SloErrorBudgetCheck");

static bool IsSloMet(double successPct, double p95Ms) => successPct >= 99.5 && p95Ms <= 250.0;
