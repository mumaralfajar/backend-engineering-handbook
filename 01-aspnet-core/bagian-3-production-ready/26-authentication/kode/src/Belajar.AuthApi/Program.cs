using Belajar.AuthApi;
using Microsoft.AspNetCore.Mvc;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<AuthService>();
builder.Services.AddProblemDetails();

var app = builder.Build();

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

app.MapGet("/api/v1/auth/me", (HttpRequest request, AuthService auth) =>
{
    AuthClaims? claims = auth.VerifyAccessToken(request.Headers.Authorization.FirstOrDefault());
    return claims is null
        ? Results.Problem(title: "Token tidak ada atau kedaluwarsa", statusCode: 401)
        : Results.Ok(claims);
});

app.Run();

public sealed record LoginRequest(string Username, string Password);
public sealed record RefreshRequest(string RefreshToken);

public partial class Program;
