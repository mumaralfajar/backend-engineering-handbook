using System;

static bool ShouldEscalate(string status, int pendingBusinessDays) =>
    (status == "Submitted" || status == "Level1Approved") && pendingBusinessDays > 2;

if (!ShouldEscalate("Submitted", 3) || ShouldEscalate("Submitted", 2))
    throw new Exception("Eskalasi hanya jika tertunda > 2 hari kerja");

Console.WriteLine("LULUS ApprovalEscalationScheduler");
