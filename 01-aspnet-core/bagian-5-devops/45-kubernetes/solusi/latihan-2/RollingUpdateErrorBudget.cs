using System.Diagnostics;

Debug.Assert(WithinRollingErrorBudget(total: 1000, failed: 3));
Debug.Assert(!WithinRollingErrorBudget(total: 1000, failed: 15));
Console.WriteLine("LULUS: RollingUpdateErrorBudget");

static bool WithinRollingErrorBudget(int total, int failed)
    => total > 0 && ((double)failed / total) * 100.0 < 1.0;
