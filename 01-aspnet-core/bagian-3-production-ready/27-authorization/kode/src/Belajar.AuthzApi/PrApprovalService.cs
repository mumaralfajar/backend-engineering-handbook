using System.Collections.Concurrent;

namespace Belajar.AuthzApi;

public sealed record PurchaseRequisition(
    string Id,
    string CompanyCode,
    string MakerSub,
    decimal TotalAmount,
    List<string> RequiredLevels,
    List<string> ApprovedBySubs,
    string Status
);

public sealed record PurchaseOrderDoc(string Id, string CompanyCode, decimal TotalAmount);

public sealed class PolicyViolationException(int statusCode, string type, string detail) : Exception(detail)
{
    public int StatusCode { get; } = statusCode;
    public string Type { get; } = type;
}

public sealed class PrApprovalService
{
    private readonly ConcurrentDictionary<string, PurchaseRequisition> _prs = new();
    private readonly ConcurrentDictionary<string, PurchaseOrderDoc> _pos = new();

    public PrApprovalService()
    {
        _pos["PO-JRF-001"] = new PurchaseOrderDoc("PO-JRF-001", "JRF", 43_000_000m);
        _pos["PO-ROTAN-001"] = new PurchaseOrderDoc("PO-ROTAN-001", "ROTAN", 15_000_000m);
    }

    public static List<string> ComputeRequiredLevels(decimal totalAmount)
    {
        if (totalAmount <= 10_000_000m) return ["SupervisorPurchasing"];
        if (totalAmount <= 100_000_000m) return ["SupervisorPurchasing", "ManajerPurchasing"];
        return ["SupervisorPurchasing", "ManajerPurchasing", "Direktur"];
    }

    public PurchaseRequisition CreatePr(string companyCode, string makerSub, decimal totalAmount)
    {
        string id = $"PR-{Guid.NewGuid().ToString("N")[..8]}";
        var pr = new PurchaseRequisition(
            id, companyCode, makerSub, totalAmount,
            ComputeRequiredLevels(totalAmount), [], "PendingApproval"
        );
        _prs[id] = pr;
        return pr;
    }

    public PurchaseRequisition ApprovePr(string id, string actorSub, string actorRole, string actorCompany)
    {
        if (!_prs.TryGetValue(id, out PurchaseRequisition? pr) || pr.CompanyCode != actorCompany)
            throw new PolicyViolationException(404, "common/not-found", "PR tidak ditemukan");

        if (pr.MakerSub == actorSub || pr.ApprovedBySubs.Contains(actorSub))
            throw new PolicyViolationException(403, "approval/self-approval-not-allowed",
                "Pembuat atau penyetuju level sebelumnya tidak boleh menyetujui ulang (BR-07)");

        int currentStep = pr.ApprovedBySubs.Count;
        if (currentStep >= pr.RequiredLevels.Count)
            throw new PolicyViolationException(409, "approval/already-approved", "PR sudah disetujui penuh");

        string expectedRole = pr.RequiredLevels[currentStep];
        if (actorRole != expectedRole)
            throw new PolicyViolationException(403, "approval/insufficient-role-level",
                $"Tahap ini membutuhkan role {expectedRole}, bukan {actorRole}");

        var updatedApprovers = new List<string>(pr.ApprovedBySubs) { actorSub };
        string nextStatus = updatedApprovers.Count == pr.RequiredLevels.Count ? "Approved" : "PendingApproval";
        PurchaseRequisition updated = pr with { ApprovedBySubs = updatedApprovers, Status = nextStatus };
        _prs[id] = updated;
        return updated;
    }

    public PurchaseOrderDoc GetPo(string id, string actorCompany)
    {
        if (!_pos.TryGetValue(id, out PurchaseOrderDoc? po) || po.CompanyCode != actorCompany)
            throw new PolicyViolationException(404, "common/not-found", "PO tidak ditemukan");
        return po;
    }
}
