using System;
using System.Collections.Generic;

static List<string> ResolveApprovers(decimal amountIdr) =>
    amountIdr > 10_000_000m
        ? ["PurchasingManager", "FinanceDirector"]
        : ["PurchasingManager"];

if (ResolveApprovers(5_000_000m).Count != 1) throw new Exception("Nominal <= 10jt cukup 1 level");
if (ResolveApprovers(25_000_000m).Count != 2) throw new Exception("Nominal > 10jt butuh 2 level");

Console.WriteLine("LULUS ApprovalMatrixResolver");
