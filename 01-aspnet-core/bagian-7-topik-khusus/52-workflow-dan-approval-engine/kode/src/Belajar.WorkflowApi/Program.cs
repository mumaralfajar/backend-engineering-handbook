using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ApprovalWorkflowEngine>();

var app = builder.Build();

app.MapPost("/api/workflow/pr/submit", (SubmitPrRequest req, ApprovalWorkflowEngine engine) =>
    Results.Ok(engine.Submit(req)));

app.MapPost("/api/workflow/pr/{id}/approve", (string id, ApprovePrRequest req, ApprovalWorkflowEngine engine) =>
    engine.Approve(id, req));

app.MapPost("/api/workflow/escalate", (int pendingBusinessDays, ApprovalWorkflowEngine engine) =>
    Results.Ok(engine.EscalateOverdue(pendingBusinessDays)));

app.Run();

public partial class Program;

public sealed record SubmitPrRequest(string DocId, string RequesterId, decimal AmountIdr);

public sealed record ApprovePrRequest(string ActorId, string? OnBehalfOfId);

public sealed class WorkflowDoc
{
    public required string DocId { get; init; }
    public required string RequesterId { get; init; }
    public required decimal AmountIdr { get; init; }
    public required List<string> RequiredLevels { get; init; }
    public int CurrentLevelIndex { get; set; }
    public string Status { get; set; } = "Submitted";
}

public sealed class ApprovalWorkflowEngine
{
    private readonly ConcurrentDictionary<string, WorkflowDoc> _docs = new();
    public ConcurrentQueue<string> AuditTrail { get; } = new();

    public WorkflowDoc Submit(SubmitPrRequest req)
    {
        var levels = req.AmountIdr > 10_000_000m
            ? new List<string> { "PurchasingManager", "FinanceDirector" }
            : new List<string> { "PurchasingManager" };

        var doc = new WorkflowDoc
        {
            DocId = req.DocId,
            RequesterId = req.RequesterId,
            AmountIdr = req.AmountIdr,
            RequiredLevels = levels,
        };
        _docs[req.DocId] = doc;
        AuditTrail.Enqueue($"SUBMIT:{req.DocId}:By={req.RequesterId}");
        return doc;
    }

    public IResult Approve(string docId, ApprovePrRequest req)
    {
        if (!_docs.TryGetValue(docId, out var doc)) return Results.NotFound();
        if (doc.RequesterId == req.ActorId)
        {
            return Results.BadRequest(new { error = "Self-approval dilarang" });
        }
        if (doc.Status is "Approved" or "Rejected")
        {
            return Results.Conflict(new { error = "Dokumen sudah selesai" });
        }

        doc.CurrentLevelIndex++;
        doc.Status = doc.CurrentLevelIndex >= doc.RequiredLevels.Count ? "Approved" : "Level1Approved";
        var delegationNote = string.IsNullOrWhiteSpace(req.OnBehalfOfId) ? "" : $":DelegatedFrom={req.OnBehalfOfId}";
        AuditTrail.Enqueue($"APPROVE:{docId}:Actor={req.ActorId}{delegationNote}:Status={doc.Status}");
        return Results.Ok(doc);
    }

    public object EscalateOverdue(int pendingBusinessDays)
    {
        var escalated = new List<string>();
        if (pendingBusinessDays > 2)
        {
            foreach (var doc in _docs.Values.Where(d => d.Status is "Submitted" or "Level1Approved"))
            {
                doc.Status = "Escalated";
                escalated.Add(doc.DocId);
                AuditTrail.Enqueue($"ESCALATE:{doc.DocId}:Days={pendingBusinessDays}");
            }
        }
        return new { escalatedCount = escalated.Count, escalated };
    }
}
