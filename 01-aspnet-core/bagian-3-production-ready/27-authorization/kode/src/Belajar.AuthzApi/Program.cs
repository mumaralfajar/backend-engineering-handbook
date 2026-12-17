using System.Security.Claims;
using System.Text;
using Belajar.AuthzApi;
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
            ValidIssuer = config["Auth:Issuer"] ?? "erp-authz-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            RoleClaimType = "role",
            NameClaimType = "sub",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton<PrApprovalService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

// Identitas pengguna HANYA dibaca dari ClaimsPrincipal terautentikasi, bukan dari header X-Actor-* client.
static (string Sub, string Role, string Company) ReadVerifiedActor(ClaimsPrincipal user)
{
    string sub = user.FindFirstValue("sub")
        ?? throw new UnauthorizedAccessException("Claim sub tidak ditemukan.");
    string role = user.FindFirstValue("role") ?? "Guest";
    string company = user.FindFirstValue("company") ?? "JRF";
    return (sub, role, company);
}

app.MapPost("/api/v1/prs", (CreatePrRequest body, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    return Results.Ok(svc.CreatePr(actor.Company, actor.Sub, body.TotalAmount));
}).RequireAuthorization();

app.MapPost("/api/v1/prs/{id}/approve", (string id, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    try
    {
        return Results.Ok(svc.ApprovePr(id, actor.Sub, actor.Role, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
}).RequireAuthorization();

app.MapGet("/api/v1/pos/{id}", (string id, ClaimsPrincipal user, PrApprovalService svc) =>
{
    var actor = ReadVerifiedActor(user);
    try
    {
        return Results.Ok(svc.GetPo(id, actor.Company));
    }
    catch (PolicyViolationException ex)
    {
        return Results.Problem(detail: ex.Message, statusCode: ex.StatusCode, type: ex.Type);
    }
}).RequireAuthorization();

app.Run();

public sealed record CreatePrRequest(decimal TotalAmount);
public partial class Program;
