using System.Text.Json;

namespace MiniErp.Api;

public static class ErpM2Endpoints
{
    public sealed record ContactReq(string CustomerId, string Phone);
    public sealed record PriceUpdateReq(decimal NewPrice);
    public sealed record CourierWebhookReq(string EventId, string DeliveryOrderNo, string Status);

    public static void MapErpM2Endpoints(this WebApplication app)
    {
        app.MapGet("/api/v1/m2/pos/{id}", (string id, HttpRequest http, ErpM2AuthSecurityService svc) =>
        {
            try
            {
                M2Principal actor = svc.VerifyToken(http.Headers.Authorization.FirstOrDefault());
                return svc.CanAccessPo(id, actor.CompanyCode) ? Results.Ok(new { id, actor.CompanyCode }) : Results.NotFound();
            }
            catch (UnauthorizedAccessException ex) { return Results.Problem(detail: ex.Message, statusCode: 401); }
        });

        app.MapPost("/api/v1/m2/prs/{id}/approve-manager", (string id, decimal total, HttpRequest http, ErpM2AuthSecurityService svc) =>
        {
            try
            {
                M2Principal actor = svc.VerifyToken(http.Headers.Authorization.FirstOrDefault());
                svc.EnsureManagerLevel(actor, total);
                return Results.Ok(new { id, approvedBy = actor.Sub });
            }
            catch (UnauthorizedAccessException ex) { return Results.Problem(detail: ex.Message, statusCode: 401); }
            catch (InvalidOperationException ex) { return Results.Problem(detail: ex.Message, statusCode: 403); }
        });

        app.MapPost("/api/v1/m2/contacts", (ContactReq req, HttpRequest http, ErpM2AuthSecurityService svc) =>
        {
            try
            {
                M2Principal actor = svc.VerifyToken(http.Headers.Authorization.FirstOrDefault());
                if (!svc.TryConsumeRateLimit(actor.Sub))
                {
                    http.HttpContext.Response.Headers.RetryAfter = "60";
                    return Results.Problem(title: "Rate limit terlampaui", statusCode: 429);
                }
                var (enc, masked) = svc.ProtectContact(actor.Sub, req.CustomerId, req.Phone);
                return Results.Ok(new { req.CustomerId, masked, encryptedLength = enc.Length });
            }
            catch (UnauthorizedAccessException ex) { return Results.Problem(detail: ex.Message, statusCode: 401); }
        });

        app.MapGet("/api/v1/m2/items/{code}", (string code, ErpM2AuthSecurityService svc) =>
            Results.Ok(new { code, price = svc.GetItemPriceCached(code) }));

        app.MapPut("/api/v1/m2/items/{code}", (string code, PriceUpdateReq req, HttpRequest http, ErpM2AuthSecurityService svc) =>
        {
            M2Principal actor = svc.VerifyToken(http.Headers.Authorization.FirstOrDefault());
            svc.UpdateItemPriceAndEvict(actor.Sub, code, req.NewPrice);
            return Results.Ok(new { code, price = req.NewPrice });
        });

        app.MapGet("/api/v1/m2/stock/{code}/live", (string code, HttpResponse res) =>
        {
            res.Headers.CacheControl = "no-store";
            return Results.Ok(new { code, cached = false });
        });

        app.MapPost("/api/v1/m2/jobs/mrp/run", (HttpRequest http, ErpM2AsyncIntegrationService svc) =>
        {
            string worker = http.Headers["X-Instance-Id"].FirstOrDefault() ?? "pod-1";
            try { return Results.Ok(svc.RunMrp(worker)); }
            catch (InvalidOperationException ex) { return Results.Problem(detail: ex.Message, statusCode: 409); }
        });

        app.MapPost("/api/v1/m2/courier/webhook", async (HttpRequest http, ErpM2AsyncIntegrationService svc) =>
        {
            using var reader = new StreamReader(http.Body);
            string raw = await reader.ReadToEndAsync();
            var body = JsonSerializer.Deserialize<CourierWebhookReq>(raw, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
            try
            {
                bool processed = svc.HandleCourierWebhook(body.EventId, raw, http.Headers["X-Signature"].FirstOrDefault());
                return Results.Ok(new { processed, handledCount = svc.WebhookHandledCount });
            }
            catch (UnauthorizedAccessException ex) { return Results.Problem(detail: ex.Message, statusCode: 401); }
        });

        app.MapPost("/api/v1/m2/items/bulk-import", (List<M2BulkRow> rows, ErpM2AsyncIntegrationService svc) =>
        {
            var (saved, invalid) = svc.BulkImportItems(rows);
            return saved ? Results.Ok(new { saved, count = rows.Count }) : Results.UnprocessableEntity(new { saved, invalid });
        });

        app.MapGet("/api/v1/m2/blobs/download", (string key, long exp, string sig, ErpM2AsyncIntegrationService svc) =>
        {
            try { return Results.Bytes(svc.DownloadSigned(key, exp, sig), "application/pdf"); }
            catch (UnauthorizedAccessException ex) { return Results.Problem(detail: ex.Message, statusCode: 403); }
        });
    }
}
