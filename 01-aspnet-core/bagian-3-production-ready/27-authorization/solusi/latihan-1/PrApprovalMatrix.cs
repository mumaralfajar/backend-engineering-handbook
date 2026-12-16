string[] LevelsFor(decimal total) =>
    total <= 10_000_000m ? ["SupervisorPurchasing"] :
    total <= 100_000_000m ? ["SupervisorPurchasing", "ManajerPurchasing"] :
    ["SupervisorPurchasing", "ManajerPurchasing", "Direktur"];

if (LevelsFor(10_000_000m).Length != 1) throw new Exception("<= 10jt cukup 1 level");
if (LevelsFor(43_000_000m).Length != 2) throw new Exception("43jt butuh 2 level");
if (LevelsFor(120_000_000m).Length != 3) throw new Exception("> 100jt butuh 3 level");

Console.WriteLine("LULUS PrApprovalMatrix");
