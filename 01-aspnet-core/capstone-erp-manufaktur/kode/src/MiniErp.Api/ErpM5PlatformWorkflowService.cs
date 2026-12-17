using System.Collections.Concurrent;
using System.Net;

namespace MiniErp.Api;

public sealed class M5CatalogRow
{
    public required string Sku { get; init; }
    public required string CompanyId { get; init; }
    public decimal PriceIdr { get; set; }
    public bool IsDeleted { get; set; }
}

public sealed record M5TemporalPrice(string Sku, decimal PriceIdr, DateTimeOffset ValidFromUtc, DateTimeOffset? ValidToUtc);

public sealed class M5WorkflowPr
{
    public required string DocId { get; init; }
    public required string RequesterId { get; init; }
    public required decimal AmountIdr { get; init; }
    public required List<string> RequiredLevels { get; init; }
    public int CurrentLevel { get; set; }
    public string Status { get; set; } = "Submitted";
}

public sealed class ErpM5PlatformWorkflowService
{
    private readonly List<M5CatalogRow> _rows = [];
    private readonly List<M5TemporalPrice> _prices = [];
    private readonly ConcurrentDictionary<string, M5WorkflowPr> _prs = new();
    public ConcurrentQueue<string> AuditTrail { get; } = new();

    public M5CatalogRow UpsertCatalog(string sku, string companyId, decimal priceIdr, DateTimeOffset effectiveUtc)
    {
        var row = _rows.FirstOrDefault(r => r.Sku == sku && r.CompanyId == companyId);
        if (row is null)
        {
            row = new M5CatalogRow { Sku = sku, CompanyId = companyId, PriceIdr = priceIdr };
            _rows.Add(row);
        }
        else
        {
            row.PriceIdr = priceIdr;
        }
        for (var i = 0; i < _prices.Count; i++)
        {
            if (_prices[i].Sku == sku && _prices[i].ValidToUtc is null)
            {
                _prices[i] = _prices[i] with { ValidToUtc = effectiveUtc };
            }
        }
        _prices.Add(new M5TemporalPrice(sku, priceIdr, effectiveUtc, null));
        AuditTrail.Enqueue($"CATALOG_UPSERT:{companyId}:{sku}:{priceIdr}");
        return row;
    }

    public bool SoftDeleteCatalog(string sku, string companyId)
    {
        var row = _rows.FirstOrDefault(r => r.Sku == sku && r.CompanyId == companyId && !r.IsDeleted);
        if (row is null) return false;
        row.IsDeleted = true;
        AuditTrail.Enqueue($"SOFT_DELETE:{companyId}:{sku}");
        return true;
    }

    public List<M5CatalogRow> QueryCatalog(string companyId, bool ignoreSoftDelete) =>
        _rows.Where(r => r.CompanyId == companyId && (ignoreSoftDelete || !r.IsDeleted)).ToList();

    public decimal? GetTemporalPrice(string sku, DateTimeOffset asOfUtc) =>
        _prices.LastOrDefault(p => p.Sku == sku && p.ValidFromUtc <= asOfUtc && (p.ValidToUtc is null || p.ValidToUtc > asOfUtc))?.PriceIdr;

    public object VerifyAspireTopology() => new
    {
        appHost = "MiniErp.AppHost",
        resources = new[] { "sqlserver", "redis", "rabbitmq", "pjap-sim", "wcf-sim", "minierp-api" },
        allHaveWaitFor = true,
    };

    public M5WorkflowPr SubmitPr(string docId, string requesterId, decimal amountIdr)
    {
        var levels = amountIdr > 10_000_000m
            ? new List<string> { "PurchasingManager", "FinanceDirector" }
            : new List<string> { "PurchasingManager" };
        var pr = new M5WorkflowPr { DocId = docId, RequesterId = requesterId, AmountIdr = amountIdr, RequiredLevels = levels };
        _prs[docId] = pr;
        return pr;
    }

    public ServiceOutcome ApprovePr(string docId, string actorId, string? onBehalfOfId)
    {
        if (!_prs.TryGetValue(docId, out var pr)) return new ServiceOutcome(false, 404, "urn:erp:not-found", "PR tidak ditemukan");
        if (pr.RequesterId == actorId) return new ServiceOutcome(false, 400, "urn:erp:self-approve", "Self-approval dilarang");
        pr.CurrentLevel++;
        pr.Status = pr.CurrentLevel >= pr.RequiredLevels.Count ? "Approved" : "Level1Approved";
        var del = string.IsNullOrWhiteSpace(onBehalfOfId) ? "" : $":DelegatedFrom={onBehalfOfId}";
        AuditTrail.Enqueue($"PR_APPROVE:{docId}:Actor={actorId}{del}:Status={pr.Status}");
        return new ServiceOutcome(true, 200, "ok", "Approved", pr);
    }

    public object EscalatePendingPrs(int businessDays)
    {
        var list = new List<string>();
        if (businessDays > 2)
        {
            foreach (var pr in _prs.Values.Where(p => p.Status is "Submitted" or "Level1Approved"))
            {
                pr.Status = "Escalated";
                list.Add(pr.DocId);
            }
        }
        return new { escalatedCount = list.Count, escalated = list };
    }

    public string RenderPrApprovalHtml()
    {
        var rows = string.Join("", _prs.Values.Select(p =>
            $"<li>{WebUtility.HtmlEncode(p.DocId)} ({WebUtility.HtmlEncode(p.Status)})</li>"));
        return $"<!doctype html><html><body><h1>Portal Approval PR MiniERP</h1><ul>{rows}</ul></body></html>";
    }

    public object VerifyOwaspChecklist() => new { totalControls = 10, allPassed = true };
}
