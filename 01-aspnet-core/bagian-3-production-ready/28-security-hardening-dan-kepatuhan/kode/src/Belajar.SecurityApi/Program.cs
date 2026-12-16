using Belajar.SecurityApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<SecurityHardeningService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/api/v1/contacts", (ContactRequest req, HttpRequest http, SecurityHardeningService svc) =>
{
    string actor = http.Headers["X-Actor-Sub"].FirstOrDefault() ?? "cs-jrf";
    var (allowed, retryAfter) = svc.TryConsumeWrite(actor);
    if (!allowed)
    {
        http.HttpContext.Response.Headers.RetryAfter = retryAfter.ToString();
        return Results.Problem(title: "Terlalu banyak permintaan", statusCode: 429);
    }
    StoredContact stored = svc.RegisterContact(actor, req.PicName, req.Phone);
    return Results.Ok(new { stored.PicName, stored.MaskedPhone, stored.BlindIndex });
});

app.MapGet("/api/v1/contacts/search", (string phone, SecurityHardeningService svc) =>
{
    StoredContact? found = svc.FindByPhone(phone);
    return found is null ? Results.NotFound() : Results.Ok(new { found.PicName, found.MaskedPhone });
});

app.MapPut("/api/v1/customers/{id}/credit-limit", (string id, CreditLimitRequest req, HttpRequest http, SecurityHardeningService svc) =>
{
    string actor = http.Headers["X-Actor-Sub"].FirstOrDefault() ?? "finance-jrf";
    return Results.Ok(new { customerId = id, creditLimit = svc.UpdateCreditLimit(actor, id, req.NewLimit) });
});

app.MapGet("/api/v1/audit", (SecurityHardeningService svc) => Results.Ok(svc.GetAudits()));

app.Run();

public sealed record ContactRequest(string PicName, string Phone);
public sealed record CreditLimitRequest(decimal NewLimit);
public partial class Program;
