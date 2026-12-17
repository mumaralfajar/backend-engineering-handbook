namespace MiniErp.Api;

public static class ErpM5Endpoints
{
    public static void MapErpM5Endpoints(this WebApplication app)
    {
        app.MapPost("/api/v1/m5/coretax/submit", (M5CoretaxRequest req, ErpM5IntegrasiAiService svc) =>
        {
            var o = svc.SubmitCoretaxPjap(req);
            return o.Ok
                ? Results.Json(o.Data, statusCode: o.StatusCode)
                : Results.Problem(type: o.Type, title: "PJAP Error", detail: o.Detail, statusCode: o.StatusCode);
        });

        app.MapPost("/api/v1/m5/h2h/batch", (M5H2HBatchRequest req, ErpM5IntegrasiAiService svc) =>
            Results.Ok(svc.CreateHostToHostBatch(req.BatchId, req.AmountsIdr)));

        app.MapGet("/api/v1/m5/legacy/route/{operation}", (string operation, ErpM5IntegrasiAiService svc) =>
            Results.Ok(new { operation, cluster = svc.ResolveYarpStranglerRoute(operation) }));

        app.MapPost("/api/v1/m5/legacy/wcf-reconcile", (M5WcfReconcileRequest req, ErpM5IntegrasiAiService svc) =>
            Results.Ok(svc.ReconcileWcfSurabayaStock(req.ErpStock, req.WcfStock)));

        app.MapPost("/api/v1/m5/copilot/ask", (M5CopilotRequest req, ErpM5IntegrasiAiService svc) =>
            Results.Ok(svc.AskErpCopilot(req.Role, req.ToolName, req.PoNote)));

        app.MapPost("/api/v1/m5/invoice/extract", (M5InvoiceExtract req, ErpM5IntegrasiAiService svc) =>
            Results.Ok(svc.ExtractInvoiceDraft(req)));

        app.MapPost("/api/v1/m5/catalog", (M5CatalogRequest req, ErpM5PlatformWorkflowService svc) =>
            Results.Ok(svc.UpsertCatalog(req.Sku, req.CompanyId, req.PriceIdr, req.EffectiveUtc)));

        app.MapDelete("/api/v1/m5/catalog/{sku}", (string sku, string companyId, ErpM5PlatformWorkflowService svc) =>
            svc.SoftDeleteCatalog(sku, companyId) ? Results.NoContent() : Results.NotFound());

        app.MapGet("/api/v1/m5/catalog", (string companyId, bool? includeDeleted, bool? auditAuthorized, ErpM5PlatformWorkflowService svc) =>
        {
            if (includeDeleted == true && auditAuthorized != true)
            {
                return Results.StatusCode(StatusCodes.Status403Forbidden);
            }
            return Results.Ok(svc.QueryCatalog(companyId, includeDeleted == true));
        });

        app.MapGet("/api/v1/m5/aspire/topology", (ErpM5PlatformWorkflowService svc) =>
            Results.Ok(svc.VerifyAspireTopology()));

        app.MapPost("/api/v1/m5/workflow/pr", (M5SubmitPrRequest req, ErpM5PlatformWorkflowService svc) =>
            Results.Ok(svc.SubmitPr(req.DocId, req.RequesterId, req.AmountIdr)));

        app.MapPost("/api/v1/m5/workflow/pr/{id}/approve", (string id, M5ApprovePrRequest req, ErpM5PlatformWorkflowService svc) =>
        {
            var o = svc.ApprovePr(id, req.ActorId, req.OnBehalfOfId);
            return o.Ok
                ? Results.Json(o.Data, statusCode: o.StatusCode)
                : Results.Problem(type: o.Type, title: "Workflow Error", detail: o.Detail, statusCode: o.StatusCode);
        });

        app.MapPost("/api/v1/m5/workflow/escalate", (int businessDays, ErpM5PlatformWorkflowService svc) =>
            Results.Ok(svc.EscalatePendingPrs(businessDays)));

        app.MapGet("/ui/m5/pr-approvals", (HttpRequest http, ErpM5PlatformWorkflowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(http.Headers["X-Entra-Oid"].ToString()))
            {
                return Results.Unauthorized();
            }
            return Results.Content(svc.RenderPrApprovalHtml(), "text/html");
        });

        app.MapGet("/api/v1/m5/hardening/owasp", (ErpM5PlatformWorkflowService svc) =>
            Results.Ok(svc.VerifyOwaspChecklist()));
    }
}

public sealed record M5H2HBatchRequest(string BatchId, List<decimal> AmountsIdr);
public sealed record M5WcfReconcileRequest(Dictionary<string, int> ErpStock, Dictionary<string, int> WcfStock);
public sealed record M5CopilotRequest(string Role, string ToolName, string PoNote);
public sealed record M5CatalogRequest(string Sku, string CompanyId, decimal PriceIdr, DateTimeOffset EffectiveUtc);
public sealed record M5SubmitPrRequest(string DocId, string RequesterId, decimal AmountIdr);
public sealed record M5ApprovePrRequest(string ActorId, string? OnBehalfOfId);
