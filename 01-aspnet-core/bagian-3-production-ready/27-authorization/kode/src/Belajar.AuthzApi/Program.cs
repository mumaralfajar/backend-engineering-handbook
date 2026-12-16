using Belajar.AuthzApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<PrApprovalService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

static (string Sub, string Role, string Company) ReadActor(HttpRequest req) => (
    req.Headers["X-Actor-Sub"].FirstOrDefault() ?? "anon",
    req.Headers["X-Actor-Role"].FirstOrDefault() ?? "Guest",
    req.Headers["X-Actor-Company"].FirstOrDefault() ?? "JRF"
);

app.MapPost("/api/v1/prs", (CreatePrRequest body, HttpRequest req, PrApprovalService svc) =>
{
    var actor = ReadActor(req);
    return Results.Ok(svc.CreatePr(actor.Company, actor.Sub, body.TotalAmount));
});

app.MapPost("/api/v1/prs/{id}/approve", (string id, HttpRequest req, PrApprovalService svc) =>
{
    var actor = ReadActor(req);
    try
    {
        return Results.Ok(svc.ApprovePr(id, actor.Sub, actor.Role, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
});

app.MapGet("/api/v1/pos/{id}", (string id, HttpRequest req, PrApprovalService svc) =>
{
    var actor = ReadActor(req);
    try
    {
        return Results.Ok(svc.GetPo(id, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
});

app.Run();

public sealed record CreatePrRequest(decimal TotalAmount);
public partial class Program;
