using System.Collections.Concurrent;
using System.Net;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<InternalPrApprovalUiService>();

var app = builder.Build();

app.MapGet("/ui/pr-approvals", (HttpRequest http, InternalPrApprovalUiService svc) =>
{
    var oid = http.Headers["X-Entra-Oid"].ToString();
    var role = http.Headers["X-Entra-Role"].ToString();
    if (string.IsNullOrWhiteSpace(oid) || role != "Approver")
    {
        return Results.Unauthorized();
    }
    return Results.Content(svc.RenderHtml(), "text/html");
});

app.MapPost("/ui/pr-approvals/{id}/approve", (string id, HttpRequest http, InternalPrApprovalUiService svc) =>
{
    var oid = http.Headers["X-Entra-Oid"].ToString();
    var token = http.Headers["X-AntiForgery-Token"].ToString();
    if (string.IsNullOrWhiteSpace(oid)) return Results.Unauthorized();
    if (token != "valid-antiforgery-token") return Results.BadRequest(new { error = "Anti-forgery token tidak valid" });
    return svc.ApprovePr(id, oid) ? Results.Ok(new { id, status = "Approved" }) : Results.NotFound();
});

app.Run();

public partial class Program;

public sealed class InternalPrApprovalUiService
{
    private readonly ConcurrentDictionary<string, (string Title, string Status)> _prs = new(
        new Dictionary<string, (string, string)>
        {
            ["PR-01"] = ("Papan Jati 50 Lembar", "Pending"),
        });

    public string RenderHtml()
    {
        var items = string.Join("", _prs.Select(kv =>
            $"<li>{WebUtility.HtmlEncode(kv.Key)} - {WebUtility.HtmlEncode(kv.Value.Title)} ({WebUtility.HtmlEncode(kv.Value.Status)})</li>"));
        return $"<!doctype html><html><body><h1>Approval PR Internal</h1><ul>{items}</ul></body></html>";
    }

    public bool ApprovePr(string id, string approverOid)
    {
        if (!_prs.TryGetValue(id, out var current)) return false;
        _prs[id] = (current.Title, $"Approved by {approverOid}");
        return true;
    }
}
