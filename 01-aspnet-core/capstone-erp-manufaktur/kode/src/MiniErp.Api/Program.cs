using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using MiniErp.Api;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, config) =>
    {
        string signingKey = config["Auth:SigningKey"] ?? "dev-only-minierp-m5-jwt-signing-key-32b!";
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "minierp-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "minierp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
var conn = builder.Configuration["ConnectionStrings:MiniErp"] ?? "Data Source=minierp.db";
builder.Services.AddDbContext<ErpDbContext>(opt => opt.UseSqlite(conn));
builder.Services.AddScoped<ErpM1Service>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ErpM2AuthSecurityService>();
builder.Services.AddSingleton<ErpM2AsyncIntegrationService>();
builder.Services.AddSingleton<ErpM3DomainService>();
builder.Services.AddSingleton<ErpM3MicroRealtimePerfService>();
builder.Services.AddSingleton<ErpM4DevopsOpsService>();
builder.Services.AddSingleton<ErpM5IntegrasiAiService>();
builder.Services.AddSingleton<ErpM5PlatformWorkflowService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ErpDbContext>();
    db.Database.EnsureCreated();
}

static IResult ToHttp(ServiceOutcome o) =>
    o.Ok
        ? Results.Json(o.Data, statusCode: o.StatusCode)
        : Results.Problem(type: o.Type, title: "Permintaan ditolak", detail: o.Detail, statusCode: o.StatusCode);

app.MapPost("/api/v1/purchase-requests", async (HttpRequest http, CreatePrRequest req, ErpM1Service svc) =>
    ToHttp(await svc.CreatePurchaseRequestAsync(http.Headers["X-Demo-User"].ToString(), req)));

app.MapPost("/api/v1/purchase-requests/{id}/approve", async (string id, HttpRequest http, string role, ErpM1Service svc) =>
    ToHttp(await svc.ApprovePurchaseRequestAsync(id, http.Headers["X-Demo-User"].ToString(), role)));

app.MapPost("/api/v1/purchase-orders", async (CreatePoRequest req, ErpM1Service svc) =>
    ToHttp(await svc.CreatePurchaseOrderAsync(req)));

app.MapPost("/api/v1/goods-receipts", async (HttpRequest http, GoodsReceiptRequest req, ErpM1Service svc) =>
    ToHttp(await svc.RecordGoodsReceiptAsync(http.Headers["Idempotency-Key"].ToString(), req)));

app.MapPost("/api/v1/inventory/issue", async (IssueStockRequest req, ErpM1Service svc) =>
    ToHttp(await svc.IssueStockAsync(req)));

app.MapPost("/api/v1/invoices", (CreateInvoiceRequest req) =>
    Results.Ok(ErpM1Service.CalculateInvoice(req)));

app.MapErpM2Endpoints();
app.MapErpM3Endpoints();
app.MapErpM4Endpoints();
app.MapErpM5Endpoints();

app.Run();

public partial class Program;
