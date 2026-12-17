using System.Security.Claims;
using System.Text;
using Belajar.AuthApi;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration, TimeProvider>((options, config, timeProvider) =>
    {
        string signingKey = config["Auth:SigningKey"] ?? "dev-only-jrf-erp-auth-signing-key-32b!";
        options.MapInboundClaims = false;
        options.TimeProvider = timeProvider;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "jrf-erp-auth",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "jrf-erp-api",
            ValidateLifetime = true,
            LifetimeValidator = (notBefore, expires, _, _) =>
            {
                DateTime now = timeProvider.GetUtcNow().UtcDateTime;
                return (notBefore is null || now >= notBefore.Value)
                    && expires is not null
                    && now < expires.Value;
            },
            ClockSkew = TimeSpan.Zero,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<AuthService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/api/v1/auth/login", (LoginRequest req, AuthService auth) =>
{
    TokenPair? pair = auth.Login(req.Username, req.Password);
    return pair is null
        ? Results.Problem(title: "Kredensial tidak valid", statusCode: 401)
        : Results.Ok(pair);
});

app.MapPost("/api/v1/auth/refresh", (RefreshRequest req, AuthService auth) =>
{
    TokenPair? pair = auth.Refresh(req.RefreshToken);
    return pair is null
        ? Results.Problem(title: "Refresh token tidak valid atau dicabut", statusCode: 401)
        : Results.Ok(pair);
});

app.MapGet("/api/v1/auth/me", (ClaimsPrincipal user) =>
{
    string sub = user.FindFirstValue("sub") ?? string.Empty;
    string role = user.FindFirstValue("role") ?? string.Empty;
    string company = user.FindFirstValue("company") ?? string.Empty;
    long exp = long.TryParse(user.FindFirstValue("exp"), out long e) ? e : 0;
    return Results.Ok(new AuthClaims(sub, role, company, exp));
}).RequireAuthorization();

app.Run();

public sealed record LoginRequest(string Username, string Password);
public sealed record RefreshRequest(string RefreshToken);

public partial class Program;
