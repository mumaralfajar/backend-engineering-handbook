using System.Security.Claims;
using System.Text;
using Belajar.SecurityApi;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, config) =>
    {
        string signingKey = config["Auth:SigningKey"]
            ?? throw new InvalidOperationException("Konfigurasi Auth:SigningKey wajib diisi.");
        if (Encoding.UTF8.GetByteCount(signingKey) < 32)
        {
            throw new InvalidOperationException("Auth:SigningKey minimal 32 byte.");
        }
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "erp-security-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<SecurityHardeningService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

static string ReadVerifiedActorSub(ClaimsPrincipal user) =>
    user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Claim sub tidak ditemukan.");

app.MapPost("/api/v1/contacts", (ContactRequest req, ClaimsPrincipal user, HttpContext http, SecurityHardeningService svc) =>
{
    string actor = ReadVerifiedActorSub(user);
    var (allowed, retryAfter) = svc.TryConsumeWrite(actor);
    if (!allowed)
    {
        http.Response.Headers.RetryAfter = retryAfter.ToString();
        return Results.Problem(title: "Terlalu banyak permintaan", statusCode: 429);
    }
    StoredContact stored = svc.RegisterContact(actor, req.PicName, req.Phone);
    // Jangan kembalikan BlindIndex ke client; cukup PicName dan MaskedPhone.
    return Results.Ok(new { stored.PicName, stored.MaskedPhone });
}).RequireAuthorization();

// Gunakan POST dengan JSON body (bukan GET query string) agar PII nomor HP tidak tercatat di URL/access log.
app.MapPost("/api/v1/contacts/search", (ContactSearchRequest req, SecurityHardeningService svc) =>
{
    StoredContact? found = svc.FindByPhone(req.Phone);
    return found is null ? Results.NotFound() : Results.Ok(new { found.PicName, found.MaskedPhone });
}).RequireAuthorization();

app.MapPut("/api/v1/customers/{id}/credit-limit", (string id, CreditLimitRequest req, ClaimsPrincipal user, SecurityHardeningService svc) =>
{
    string actor = ReadVerifiedActorSub(user);
    return Results.Ok(new { customerId = id, creditLimit = svc.UpdateCreditLimit(actor, id, req.NewLimit) });
}).RequireAuthorization();

app.MapGet("/api/v1/audit", (SecurityHardeningService svc) => Results.Ok(svc.GetAudits()))
    .RequireAuthorization();

app.Run();

public sealed record ContactRequest(string PicName, string Phone);
public sealed record ContactSearchRequest(string Phone);
public sealed record CreditLimitRequest(decimal NewLimit);
public partial class Program;
