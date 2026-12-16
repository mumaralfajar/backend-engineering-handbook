bool CanApprove(string makerSub, IReadOnlyCollection<string> previousApprovers, string candidateSub) =>
    candidateSub != makerSub && !previousApprovers.Contains(candidateSub);

if (CanApprove("staf-1", [], "staf-1")) throw new Exception("Self-approval wajib ditolak");
if (CanApprove("staf-1", ["spv-1"], "spv-1")) throw new Exception("Double-level approval wajib ditolak");
if (!CanApprove("staf-1", ["spv-1"], "mgr-1")) throw new Exception("Penyetuju berbeda wajib diizinkan");

Console.WriteLine("LULUS SegregationOfDutiesGuard");
